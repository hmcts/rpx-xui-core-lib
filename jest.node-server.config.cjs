module.exports = {
  clearMocks: true,
  restoreMocks: true,
  moduleFileExtensions: ['ts', 'js'],
  roots: ['<rootDir>/projects/core-lib/node/server'],
  testEnvironment: 'node',
  testMatch: ['**/*.spec.ts'],
  ...(process.env.CORE_SOURCE_COVERAGE === '1' ? {
    collectCoverage: true,
    coverageProvider: 'babel',
    collectCoverageFrom: [
      'projects/core-lib/node/server/**/*.ts',
      '!projects/core-lib/node/server/**/*.spec.ts',
      '!projects/core-lib/node/server/**/*.d.ts',
      '!projects/core-lib/node/server/**/*.mock.ts',
      '!projects/core-lib/node/server/**/test/**',
    ],
    coverageReporters: ['json'],
    coverageDirectory: `${__dirname}/test-results/source-coverage/node/raw`,
  } : {}),
  transform: {
    '^.+\\.tsx?$': [
      '<rootDir>/projects/core-lib/node/node_modules/ts-jest',
      { tsconfig: `${__dirname}/projects/core-lib/node/tsconfig.json` },
    ],
  },
};
