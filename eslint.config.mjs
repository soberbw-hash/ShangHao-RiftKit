// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/**
 * 把原来写在 AGENTS.md / DESIGN_SYSTEM.md 里的约定变成会失败的检查。
 *
 * 原则：只保留「机器能判定、且曾经真的出过错」的规则。
 * 需要人类判断的（比如产品取舍）不放进 lint，避免制造噪音后被整体忽略。
 */
export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "src-tauri/target/**",
      "artifacts/**",
      "src/data/generated*.ts",
      "docs/**",
      "bench/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.{ts,tsx}", "tests/**/*.{ts,tsx}", "packages/**/*.ts"],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // 生产代码禁止随手 console.log：日志走 toast 或 Rust 侧日志文件
      "no-console": ["error", { allow: ["warn", "error", "info"] }],
      eqeqeq: ["error", "always"],
      "prefer-const": "error",
      "no-var": "error",
      // any 会掩盖真实的数据形状问题；确实要逃逸时用 unknown + 收窄
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],

      /**
       * 设计 Token 唯一来源：组件里不允许出现字面量颜色。
       * 例外：src/design-system/tokens.ts 与数据文件本身。
       */
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/]",
          message: "禁止字面量颜色，请使用 design-system/tokens 里的 CSS 变量或 Token 常量",
        },
        {
          selector: "TemplateElement[value.raw=/rgba?\\(/]",
          message: "禁止内联 rgba()，请使用 --sg-* 变量",
        },
      ],

      /**
       * 深相对路径（../../../）会把重构成本放大，统一用 @/ 别名。
       */
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../../../*", "../../../../*"],
              message: "跨三层以上的相对导入请改用 @/ 别名",
            },
          ],
        },
      ],
    },
  },
  {
    // 设计系统与数据文件本身就是 Token / 字面量的定义处
    files: [
      "src/design-system/tokens.ts",
      "src/data/**/*.ts",
      // 档位色属于「数据」（每个档位一个固定色，供图表与徽章共用），不是 UI 主题色
      "src/features/scoring/engine.ts",
      "tests/**/*.ts",
      "scripts/**/*.mjs",
    ],
    rules: { "no-restricted-syntax": "off", "no-console": "off" },
  },
  {
    // 构建脚本与 node 侧工具允许 console
    files: ["scripts/**/*.mjs", "vite.config.ts", "eslint.config.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } },
    rules: { "no-console": "off" },
  },
);
