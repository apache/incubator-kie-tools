const path = require("path");
// Resolved through webpack-cli's own module scope so plugins built here come from the exact same
// webpack instance the CLI uses to run the Compiler. pnpm can install more than one physical copy
// of the same webpack version split by peer-dependency signature, and webpack's
// internal `instanceof` checks throw when the plugin and the Compiler differ.
const webpack = require(
  require.resolve("webpack", { paths: [path.dirname(require.resolve("webpack-cli/package.json"))] })
);

const BundleLicensesPlugin = require("../webpack-base/BundleLicensesPlugin");

module.exports = {
  entry: {
    "monaco.min": "./src/monaco.min.ts",
  },
  output: {
    libraryTarget: "umd",
    library: "monaco",
    filename: "[name].js",
    path: path.resolve(__dirname, "dist/standalone"),
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        loader: require.resolve("ts-loader"),
      },
      {
        test: /\.css$/,
        use: [require.resolve("style-loader"), require.resolve("css-loader")],
      },
      {
        test: /\.ttf$/,
        use: [require.resolve("url-loader")],
      },
    ],
  },
  plugins: [
    new BundleLicensesPlugin(),
    new webpack.optimize.LimitChunkCountPlugin({
      maxChunks: 1,
    }),
  ],
};
