/**
 * PostCSS configuration
 *
 * This config is used by both webpack and rspack for CSS processing.
 * - Webpack: Uses postcss-loader in webpack.rules.ts (UnoCSS handled by @unocss/webpack plugin)
 * - Rspack: Uses postcss-loader in rspack.rules.ts (UnoCSS handled by UnoCSSRspackPlugin)
 *
 * Note: The @unocss/postcss plugin is included but won't conflict with the webpack/rspack
 * UnoCSS plugins since they handle the virtual module resolution separately.
 */
module.exports = {
  plugins: {
    // Standard PostCSS plugins can be added here
    // autoprefixer: {}, // Uncomment if you need autoprefixer
  },
};
