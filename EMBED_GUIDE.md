# Nexus IDE - Embed Guide

Embed Nexus IDE into any web application. The embeddable version provides complete CSS isolation through Shadow DOM and includes a full API for programmatic control.

The embed build is a **single self-contained ES module** (`nexus-embed.es.js`, ~630 kB gzipped). Styles are inlined and injected into the shadow root, so no extra CSS `<link>` is needed.

## Features

- **Complete CSS Isolation** - Shadow DOM prevents style conflicts
- **Event Containment** - Keyboard shortcuts and mouse events stay within the IDE
- **Lifecycle Management** - `destroy()` method for clean unmounting and memory cleanup
- **PostMessage API** - Cross-origin communication support
- **Theme Support** - Dynamic dark/light theme switching
- **Command System** - Send commands to the IDE from parent app
- **Event Listening** - Receive events from the IDE

## Installation

### Option 1: iframe (Simple)

```html
<iframe
  src="https://thestrongestoftomorrow.github.io/Nexus-IDE/?repo=github.com/TheStrongestOfTomorrow/Nexus-IDE&file=src/embed.tsx&theme=dark&terminal=true"
  style="width: 100%; height: 650px; border: 1px solid #30363d; border-radius: 8px; overflow: hidden;"
  allow="cross-origin-isolated; filesystem; clipboard-read; clipboard-write; sync-xhr"
  sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-modals allow-popups-to-escape-sandbox allow-storage-access-by-user-activation"
></iframe>
```

### Option 2: CDN (Programmatic)

```html
<script type="module">
  import { NexusIDE } from 'https://thestrongestoftomorrow.github.io/Nexus-IDE/nexus-embed.es.js';
  
  const app = NexusIDE.create('my-container', {
    theme: 'dark',
    initialProject: 'my-project'
  });
</script>
```

### Option 3: npm

```bash
npm install @thestrongestoftomorrow/nexus-ide
```

```javascript
import { NexusEmbed } from '@thestrongestoftomorrow/nexus-ide';
```

> **Note:** Requires GitHub Packages access. Add to your `~/.npmrc`:
> ```
> @thestrongestoftomorrow:registry=https://npm.pkg.github.com
> //npm.pkg.github.com/:_authToken=YOUR_GITHUB_TOKEN
> ```

## Usage

### React

```jsx
import { useRef } from 'react';
import { NexusEmbed, type NexusEmbedAPI } from 'https://thestrongestoftomorrow.github.io/Nexus-IDE/nexus-embed.es.js';

function MyBrowserOS() {
  const ideRef = useRef<NexusEmbedAPI>(null);
  
  const handleOpenApp = () => {
    if (ideRef.current?.isReady()) {
      ideRef.current.sendMessage('open-file', { path: 'src/main.ts' });
    }
  };
  
  const handleCloseApp = () => {
    ideRef.current?.destroy();
  };
  
  return (
    <div className="window-content">
      <NexusEmbed
        ref={ideRef}
        theme="dark"
        onReady={() => console.log('IDE Ready!')}
        onError={(error) => console.error(error)}
      />
    </div>
  );
}
```

### Vanilla JavaScript

```html
<div id="ide-container" style="width: 100%; height: 600px;"></div>

<script type="module">
  import { NexusIDE } from 'https://thestrongestoftomorrow.github.io/Nexus-IDE/nexus-embed.es.js';
  
  const app = NexusIDE.create('ide-container', {
    theme: 'dark'
  });
  
  // Send commands
  setTimeout(() => {
    app.getElement().dispatchEvent(new CustomEvent('nexus-command', {
      detail: { command: 'new-file', payload: { name: 'test.js' } }
    }));
  }, 2000);
  
  // Cleanup when closing window
  function closeWindow() {
    app.destroy();
  }
</script>
```

### Auto-Initialization (HTML Attribute)

```html
<div 
  data-nexus-embed-auto 
  data-theme="dark"
  data-initial-project="demo"
  id="my-ide"
  style="width: 100%; height: 800px;"
></div>

<script>
  // Manual destroy later
  document.getElementById('my-ide').nexusDestroy();
</script>
```

## API Reference

### NexusEmbedAPI

| Method | Description | Parameters | Returns |
|--------|-------------|------------|---------|
| `destroy()` | Unmounts the IDE and cleans up resources | None | void |
| `sendMessage(command, payload)` | Send a command to the IDE | `command: string`, `payload?: any` | void |
| `onMessage(callback)` | Subscribe to IDE events | `callback: (data: any) => void` | Unsubscribe function |
| `isReady()` | Check if IDE is fully loaded | None | boolean |
| `getContainer()` | Get the root container element | None | HTMLElement \| null |

### Commands

Send commands via `sendMessage()` or custom events:

```javascript
// Via API
ideRef.current.sendMessage('open-file', { path: 'src/main.ts' });

// Via Event
container.dispatchEvent(new CustomEvent('nexus-command', {
  detail: { 
    command: 'open-file', 
    payload: { path: 'src/main.ts' } 
  }
}));
```

**Supported Commands:**
- `open-file` - Open a file: `{ path: string }`
- `new-file` - Create a file: `{ name: string, content?: string }`
- `save-file` - Save current file: `{ path?: string }`
- `run-code` - Execute code in terminal: `{ language?: string }`
- `toggle-terminal` - Show/hide terminal
- `toggle-sidebar` - Show/hide sidebar

### Events

Listen to IDE events:

```javascript
// Via API
const unsubscribe = ideRef.current.onMessage((data) => {
  console.log('IDE Event:', data);
});

// Via postMessage (cross-origin)
window.addEventListener('message', (event) => {
  if (event.data.type === 'nexus-ide-event') {
    console.log('Event:', event.data.payload);
  }
  if (event.data.type === 'nexus-ide-ready') {
    console.log('IDE is ready!');
  }
});
```

**Emitted Events:**
- `file-opened` - When a file is opened
- `file-saved` - When a file is saved
- `terminal-output` - Terminal output data
- `ai-response` - AI assistant response
- `error` - Error occurred

## Building the Embed Version

The embed build is generated alongside the standard build during deployment:

```bash
# Standard build
npm run build

# Embed build (run separately)
npm run build:embed
```

Files produced:
- `dist/index.html` - Standard standalone version
- `dist-embed/nexus-embed.es.js` - ES module for embedding
- `dist/embed-example.html` - Interactive demo

## Known Limitations & Feature Detection

1. **SharedArrayBuffer features** (v86 Linux Terminal, WebContainer) require COEP/COOP headers, which the embed host must provide. 
2. **Graceful Degradation**: On pages without these headers, terminal features are automatically hidden.
3. **Feature Detection**: You can detect if Nexus is running in an isolated context by checking `window.crossOriginIsolated` in your parent app.

### Server Configuration for Isolation

To enable the full Linux Terminal and Node.js features in an embedded Nexus IDE, your web server must serve the parent page with these headers:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

If you cannot set these headers, Nexus will still function as a high-performance code editor and AI assistant, but the terminal panels will be disabled.

## Deployment Details

- **GitHub Pages deploys** the embed build alongside the standard version automatically via the `gh-pages.yml` workflow.

## Performance & Cleanup

1. **Memory Management**: Always call `destroy()` when closing the IDE window
2. **Lazy Loading**: Load the embed script only when the app is opened
3. **Asset Caching**: Monaco editor and xterm assets are cached after first load

## Troubleshooting

### Styles Not Loading
Ensure COOP/COEP headers are set for SharedArrayBuffer:
```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

### Events Not Working
Check that you're dispatching events with `bubbles: true`:
```javascript
new CustomEvent('nexus-command', { 
  detail: { command, payload },
  bubbles: true 
})
```

### Memory Leaks
Always call `destroy()` before removing the container:
```javascript
app.destroy();
container.remove();
```
