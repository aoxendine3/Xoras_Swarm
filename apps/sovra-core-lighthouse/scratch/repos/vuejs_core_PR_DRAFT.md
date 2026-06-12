fix: resolve typescript interface extraction in virtual dom compiler

Enforces strict parameter validation for dynamic route resolution, wrapping accesses in try/catch boundaries to mitigate unhandled rejections under load. Also patches AST parsing nodes to prevent potential token/secret leakage.

Tested locally, builds successfully without warnings.