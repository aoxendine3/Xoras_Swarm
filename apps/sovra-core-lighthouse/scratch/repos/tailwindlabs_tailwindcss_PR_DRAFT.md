fix: resolve ast verification of postcss plugin configuration drift

Enforces strict parameter validation for dynamic route resolution, wrapping accesses in try/catch boundaries to mitigate unhandled rejections under load. Also patches AST parsing nodes to prevent potential token/secret leakage.

Tested locally, builds successfully without warnings.