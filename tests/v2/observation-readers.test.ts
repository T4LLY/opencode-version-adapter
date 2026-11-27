import assert from "node:assert/strict";
import { test } from "node:test";
import { createV2ToolCatalog, createV2VcsDiffReader } from "../../src/adapters/v2/capabilities/observation-readers.js";

test("MCP evidence requires exact unique catalog IDs and namespaces", async () => {
  const tool = { list() { assert.equal(this,tool); return [
    {id:"mcp.one",options:{namespace:"server"}}, {id:"builtin",options:{}},
    {id:"mcp.unrelated",options:{namespace:"other"}}, {id:"dup",options:{namespace:"server"}},
    {id:"dup",options:{namespace:"server"}}, {id:"ambiguous",options:{namespace:"duplicate"}},
  ]; } };
  const mcp = { list() { assert.equal(this,mcp); return [{name:"server"},{name:"duplicate"},{name:"duplicate"}]; } };
  assert.deepEqual(await createV2ToolCatalog({tool,mcp}).mcpTools(),[{id:"mcp.one",namespace:"server"}]);
  await assert.rejects(createV2ToolCatalog({tool}).mcpTools());
  await assert.rejects(createV2ToolCatalog({tool:{list:()=>({})},mcp}).mcpTools());
});
test("VCS observation uses measured working mode and projects only known fields", async () => {
  const vcs = { diff(args:unknown) { assert.equal(this,vcs); assert.deepEqual(args,{mode:"working",context:3}); return [{file:"a.txt",patch:"+new\n",additions:1,deletions:0,status:"modified",env:{secret:"ignored"}},{file:"b.txt",additions:-1}]; } };
  assert.deepEqual(await createV2VcsDiffReader({vcs}).working(),[{file:"a.txt",patch:"+new\n",additions:1,deletions:0,status:"modified"},{file:"b.txt"}]);
  await assert.rejects(createV2VcsDiffReader({}).working());
});
