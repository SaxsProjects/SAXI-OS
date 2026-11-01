import { TaskExecutorRegistry } from './task-executor-registry.service';

describe('TaskExecutorRegistry', () => {
  it('returns undefined for a task type nothing has registered', () => {
    const registry = new TaskExecutorRegistry();
    expect(registry.get('unknown_type')).toBeUndefined();
  });

  it('returns the registered executor for a known task type', async () => {
    const registry = new TaskExecutorRegistry();
    registry.register('do_thing', async () => ({ done: true }));
    const executor = registry.get('do_thing');
    expect(executor).toBeDefined();
    await expect(executor!({} as any)).resolves.toEqual({ done: true });
  });

  it('lets a later registration override an earlier one for the same type', async () => {
    const registry = new TaskExecutorRegistry();
    registry.register('do_thing', async () => ({ version: 1 }));
    registry.register('do_thing', async () => ({ version: 2 }));
    await expect(registry.get('do_thing')!({} as any)).resolves.toEqual({ version: 2 });
  });
});
