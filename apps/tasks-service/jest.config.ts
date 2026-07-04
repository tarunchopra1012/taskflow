export default {
  displayName: 'tasks-service',
  preset: '../../jest.preset.js',
  testEnvironment: 'node',
  transform: {
    // ts-jest v29 is required for Jest 30 compatibility
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  moduleFileExtensions: ['ts', 'js', 'html'],
  coverageDirectory: '../../coverage/apps/tasks-service',
};
