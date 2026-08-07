import { buildAgentRegistrySeedSql } from '@saxi-os/agent-contracts';

process.stdout.write(buildAgentRegistrySeedSql() + '\n');
