module.exports = {
  testEnvironment: 'node', testMatch: ['**/__tests__/flow.test.ts'],
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }] },
  setupFiles: ['./jest.setup.js'],
  moduleNameMapper: { '^react-native$': '<rootDir>/__mocks__/rn.js', '^react-native-url-polyfill/auto$': '<rootDir>/__mocks__/empty.js', '^expo-crypto$': '<rootDir>/__mocks__/crypto.js' },
};
