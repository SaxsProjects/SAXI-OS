import { Injectable, BadRequestException } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { TasksService } from '../agents/tasks.service';

export interface CodeReviewInput {
  pullRequestId: string;
  projectId: string;
  modifiedFiles: string[];
}

interface CheckResult {
  check: string;
  status: 'pass' | 'fail' | 'not_verified';
  note: string;
}

// npm workspace scripts (build/start/test) always run with apps/api as the process cwd,
// so the monorepo root is two levels up from there.
const REPO_ROOT = resolve(process.cwd(), '..', '..');

const SECRET_PATTERN = /(?:api[_-]?key|secret|password|token)\s*[:=]\s*['"][A-Za-z0-9+/=_-]{8,}['"]|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/i;
const BLOCKING_CALL_PATTERN = /\breadFileSync\(|\bwriteFileSync\(|\bexecSync\(|while\s*\(\s*true\s*\)/;
const BRANCH_KEYWORD_PATTERN = /\b(if|else|for|while|switch|case|catch)\b|&&|\|\|/g;
const FRONTEND_DB_ACCESS_PATTERN = /from\s+['"]pg['"]|from\s+['"]drizzle-orm|\bDATABASE_URL\b/;
const KNOWN_BACKEND_SUFFIXES = ['.service.ts', '.controller.ts', '.module.ts', '.repository.ts', '.guard.ts', '.spec.ts', '.dto.ts', '.entity.ts'];

@Injectable()
export class CodeReviewService {
  constructor(private readonly tasksService: TasksService) {}

  async reviewPullRequest(input: CodeReviewInput) {
    if (!input.pullRequestId || !input.projectId || !input.modifiedFiles?.length) {
      throw new BadRequestException('pullRequestId, projectId, and modifiedFiles are required');
    }

    const task = await this.tasksService.createTask({
      agentKey: 'code-review',
      type: 'review_architecture',
      payload: input as unknown as Record<string, unknown>,
      projectId: input.projectId,
      requestedBy: 'devops',
    });

    const reviewDetails = this.runChecks(input.modifiedFiles);
    const isApproved = reviewDetails.every((r) => r.status === 'pass');

    await this.tasksService.updateStatus(task.id, 'completed', {
      result: { approved: isApproved, reviewDetails },
      completedAt: new Date().toISOString(),
    });

    return {
      taskId: task.id,
      pullRequestId: input.pullRequestId,
      approved: isApproved,
      reviewDetails,
    };
  }

  private runChecks(modifiedFiles: string[]): CheckResult[] {
    const files = modifiedFiles.map((relativePath) => {
      const absolutePath = resolve(REPO_ROOT, relativePath);
      const readable = existsSync(absolutePath);
      return { relativePath, content: readable ? readFileSync(absolutePath, 'utf8') : null };
    });

    return [
      this.checkNaming(files),
      this.checkSecurity(files),
      this.checkPerformance(files),
      this.checkComplexity(files),
      this.checkDocumentation(files),
      this.checkArchitecture(files),
    ];
  }

  private checkNaming(files: Array<{ relativePath: string }>): CheckResult {
    const offenders = files.filter(({ relativePath }) => {
      if (!relativePath.startsWith('apps/api/')) return false;
      return !KNOWN_BACKEND_SUFFIXES.some((suffix) => relativePath.endsWith(suffix));
    });
    return offenders.length === 0
      ? { check: 'review_naming', status: 'pass', note: 'File names follow the NestJS module/suffix convention' }
      : { check: 'review_naming', status: 'fail', note: `Non-conventional backend file name(s): ${offenders.map((o) => o.relativePath).join(', ')}` };
  }

  private checkSecurity(files: Array<{ relativePath: string; content: string | null }>): CheckResult {
    const unreadable = files.filter((f) => f.content === null);
    if (unreadable.length === files.length) {
      return { check: 'review_security', status: 'not_verified', note: 'No modified file content could be read from disk' };
    }
    const offenders = files.filter((f) => f.content && SECRET_PATTERN.test(f.content));
    return offenders.length === 0
      ? { check: 'review_security', status: 'pass', note: 'No hardcoded secret patterns detected in readable files' }
      : { check: 'review_security', status: 'fail', note: `Possible hardcoded secret in: ${offenders.map((o) => o.relativePath).join(', ')}` };
  }

  private checkPerformance(files: Array<{ relativePath: string; content: string | null }>): CheckResult {
    const unreadable = files.filter((f) => f.content === null);
    if (unreadable.length === files.length) {
      return { check: 'review_performance', status: 'not_verified', note: 'No modified file content could be read from disk' };
    }
    const offenders = files.filter((f) => f.content && BLOCKING_CALL_PATTERN.test(f.content));
    return offenders.length === 0
      ? { check: 'review_performance', status: 'pass', note: 'No synchronous blocking calls detected in readable files' }
      : { check: 'review_performance', status: 'fail', note: `Synchronous blocking call detected in: ${offenders.map((o) => o.relativePath).join(', ')}` };
  }

  private checkComplexity(files: Array<{ relativePath: string; content: string | null }>): CheckResult {
    const readableFiles = files.filter((f): f is { relativePath: string; content: string } => f.content !== null);
    if (readableFiles.length === 0) {
      return { check: 'review_complexity', status: 'not_verified', note: 'No modified file content could be read from disk' };
    }
    const offenders = readableFiles.filter((f) => {
      const lineCount = f.content.split('\n').length;
      const branchCount = (f.content.match(BRANCH_KEYWORD_PATTERN) ?? []).length;
      return lineCount > 0 && branchCount / lineCount > 0.35;
    });
    return offenders.length === 0
      ? { check: 'review_complexity', status: 'pass', note: 'Branching density within bounds (<=0.35 per line)' }
      : { check: 'review_complexity', status: 'fail', note: `High branching density in: ${offenders.map((o) => o.relativePath).join(', ')}` };
  }

  private checkDocumentation(files: Array<{ relativePath: string; content: string | null }>): CheckResult {
    const readableFiles = files.filter((f): f is { relativePath: string; content: string } => f.content !== null);
    if (readableFiles.length === 0) {
      return { check: 'review_documentation', status: 'not_verified', note: 'No modified file content could be read from disk' };
    }
    const offenders = readableFiles.filter((f) => !/\/\/|\/\*/.test(f.content));
    return offenders.length === 0
      ? { check: 'review_documentation', status: 'pass', note: 'Readable files contain at least one comment' }
      : { check: 'review_documentation', status: 'fail', note: `No comments found in: ${offenders.map((o) => o.relativePath).join(', ')}` };
  }

  private checkArchitecture(files: Array<{ relativePath: string; content: string | null }>): CheckResult {
    const frontendFiles = files.filter((f) => f.relativePath.startsWith('apps/web/') && f.content !== null);
    const offenders = frontendFiles.filter((f) => FRONTEND_DB_ACCESS_PATTERN.test(f.content as string));
    return offenders.length === 0
      ? { check: 'review_architecture', status: 'pass', note: 'No frontend file accesses the database layer directly' }
      : { check: 'review_architecture', status: 'fail', note: `Frontend file bypasses the API and touches the DB layer: ${offenders.map((o) => o.relativePath).join(', ')}` };
  }
}
