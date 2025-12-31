/**
 * Panel Templates Module
 * HTML templates for webview panels
 */

// ============================================================================
// WORKFLOW HTML GENERATOR
// ============================================================================

export interface WorkflowData {
  mermaid: string;
  nodeContexts: Record<string, unknown>;
}

export function generateWorkflowHtml(workflow: WorkflowData): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DECA Workflow</title>
  <script src="https://cdn.jsdelivr.net/npm/mermaid@11.4.0/dist/mermaid.min.js" integrity="sha384-EvL7Bl+p3glJuXGwPQkCHEKLqheBqS7tnFXW9p2Hmo/v8x/2dJ6BmlgIzKrYdMXi" crossorigin="anonymous"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; }
    .container { display: flex; height: 100vh; }
    .diagram-panel { flex: 1; overflow: auto; padding: 20px; background: white; }
    .sidebar { width: 300px; background: #1a1a2e; color: white; overflow-y: auto; padding: 20px; }
    .sidebar h1 { font-size: 18px; margin-bottom: 20px; }
    .sidebar p { font-size: 12px; opacity: 0.7; }
    #mermaid-diagram { min-height: 400px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="diagram-panel">
      <div id="mermaid-diagram"></div>
    </div>
    <div class="sidebar">
      <h1>📊 DECA Workflow</h1>
      <p>Generated: ${new Date().toISOString()}</p>
      <p style="margin-top: 20px;">${Object.keys(workflow.nodeContexts).length} pages mapped</p>
    </div>
  </div>
  <script>
    mermaid.initialize({ startOnLoad: false, theme: 'default' });
    async function render() {
      const { svg } = await mermaid.render('diagram', \`${workflow.mermaid.replace(/`/g, '\\`')}\`);
      // Note: Mermaid SVG is trusted library output from workflow data, not user input - safe for innerHTML
      document.getElementById('mermaid-diagram').innerHTML = svg;
    }
    render();
  </script>
</body>
</html>`;
}

