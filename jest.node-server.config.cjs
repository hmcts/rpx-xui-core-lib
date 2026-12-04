module.exports = {
  clearMocks: true,
  restoreMocks: true,
  moduleFileExtensions: ['ts', 'js'],
  roots: ['<rootDir>/projects/core-lib/node/server'],
  testEnvironment: 'node',
  testMatch: ['**/*.spec.ts'],
  ...(process.env.CORE_SOURCE_COVERAGE === '1' ? {
    collectCoverage: true,
    roots: ['<rootDir>/projects/core-lib/node'],
    testMatch: ['<rootDir>/projects/core-lib/node/server/**/*.spec.ts'],
    coverageProvider: 'babel',
    collectCoverageFrom: [
      'projects/core-lib/node/**/*.ts',
      '!projects/core-lib/node/**/*.spec.ts',
      '!projects/core-lib/node/**/*.test.ts',
      '!projects/core-lib/node/**/*.d.ts',
      '!projects/core-lib/node/**/*.mock.ts',
      '!projects/core-lib/node/**/*.fixture.ts',
      '!projects/core-lib/node/**/{test,testing,test-data,__tests__,__mocks__,fixtures}/**',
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
