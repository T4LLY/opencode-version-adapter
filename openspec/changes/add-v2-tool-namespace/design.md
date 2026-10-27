# Design

The server plugin accepts `v2ToolNamespace: { name, description }`. It forwards
this option only on the V2 setup path to `createIntegratedV2Adapter` and the
custom-tool registration capability. The shared tool map remains keyed by the
base tool name, including on V1.

Inside the synchronous V2 Tool transform callback, register the namespace once
using `editor.namespace(...)`, then add each tool with
`options: { namespace: name, codemode: false }`. The host determines effective
names and handles registration precedence, reload, and cleanup. OVA never
rewrites names or imitates namespace semantics on V1. If a selected V2 host
lacks the native namespace editor method, required registration fails closed.

The direct-tool `codemode: false` setting prevents the host's namespaced-tool
Code Mode default from changing how existing tools are exposed. This feature
does not guarantee collision freedom against another tool using the same
namespace and base name.
