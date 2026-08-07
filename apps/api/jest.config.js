module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  setupFiles: ['reflect-metadata'],
  moduleNameMapper: {
    '^@saxi-os/agent-contracts$': '<rootDir>/../../../packages/agent-contracts/src/index.ts',
    '^@saxi-os/ai-gateway$': '<rootDir>/../../../packages/ai-gateway/src/index.ts',
  },
};
