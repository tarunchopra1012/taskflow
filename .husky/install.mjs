// Prevents Husky from running in CI environments where hooks aren't needed
if (process.env.CI === 'true' || process.env.NODE_ENV === 'production') {
  process.exit(0);
}
const husky = (await import('husky')).default;
console.log(husky());
