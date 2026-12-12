/** Jest config scoped to virtual-queue tests (pure + Redis real si REDIS_URL_TEST). */
module.exports = {
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          module: 'commonjs',
          esModuleInterop: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          strict: true,
          skipLibCheck: true,
          paths: {
            '@boletera/shared': ['../../../../../packages/shared/src/index.ts'],
            '@boletera/venue-engine': ['../../../../../packages/venue-engine/src/index.ts'],
          },
        },
        isolatedModules: true,
      },
    ],
  },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@boletera/shared$': '<rootDir>/../../../../../packages/shared/src/index.ts',
    '^@boletera/venue-engine$': '<rootDir>/../../../../../packages/venue-engine/src/index.ts',
    '^@prisma/client$': '<rootDir>/../../../../../packages/database/generated/client',
  },
};
