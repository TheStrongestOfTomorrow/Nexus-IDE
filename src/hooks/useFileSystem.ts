import { useState, useEffect, useRef, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { openDB } from 'idb';

function safeParse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export interface FileNode {
  id: string;
  name: string;
  content: string;
  originalContent?: string;
  language: string;
  handle?: FileSystemFileHandle;
}

const DEFAULT_FILES: FileNode[] = [
  {
    id: '1',
    name: 'index.html',
    content: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>Nexus 5.5.7 Project</title>\n  <script src="https://cdn.tailwindcss.com"></script>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body class="bg-slate-900 text-white min-h-screen flex flex-col items-center justify-center p-8">\n  <div id="app" class="max-w-2xl w-full bg-slate-800/50 backdrop-blur-xl p-12 rounded-3xl border border-white/10 shadow-2xl text-center space-y-6 animate-in fade-in zoom-in duration-700">\n    <div class="w-24 h-24 bg-indigo-500 rounded-3xl mx-auto flex items-center justify-center shadow-lg shadow-indigo-500/20 rotate-12 hover:rotate-0 transition-transform duration-500">\n      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-white"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>\n    </div>\n    <h1 class="text-5xl font-black tracking-tighter bg-gradient-to-br from-white to-white/50 bg-clip-text text-transparent">NEXUS 5.5.7</h1>\n    <p class="text-slate-400 text-lg font-medium leading-relaxed">Welcome to your new high-performance workspace. Edit files to see changes instantly with real-time preview.</p>\n    <div class="pt-6 flex gap-4 justify-center">\n      <button class="px-8 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-bold transition-all shadow-lg shadow-indigo-600/20 uppercase tracking-widest text-xs">Get Started</button>\n      <button class="px-8 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-2xl font-bold transition-all border border-white/10 uppercase tracking-widest text-xs">Documentation</button>\n    </div>\n  </div>\n  <script src="script.js"></script>\n</body>\n</html>',
    language: 'html',
  },
  {
    id: '2',
    name: 'style.css',
    content: '@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap");\n\n:root {\n  --nexus-accent: #6366f1;\n}\n\nbody {\n  font-family: "Inter", system-ui, sans-serif;\n  margin: 0;\n  overflow-x: hidden;\n}\n\n#app {\n  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);\n}\n\n#app:hover {\n  transform: translateY(-4px);\n}',
    language: 'css',
  },
  {
    id: '3',
    name: 'script.js',
    content: '// Nexus 5.5.7 Runtime\nconsole.log("%c NEXUS 5.5.7 %c Ready ", "background: #6366f1; color: white; font-weight: bold; border-radius: 4px 0 0 4px; padding: 2px 6px;", "background: #1e293b; color: #94a3b8; border-radius: 0 4px 4px 0; padding: 2px 6px;");\n\n// Interactive elements\ndocument.querySelectorAll("button").forEach(btn => {\n  btn.addEventListener("click", () => {\n    console.log(`%c Action %c ${btn.innerText} clicked`, "color: #6366f1; font-weight: bold;", "color: inherit;");\n    btn.style.transform = "scale(0.95)";\n    setTimeout(() => btn.style.transform = "", 100);\n  });\n});',
    language: 'javascript',
  },
  {
    id: '4',
    name: 'nexus.config.json',
    content: '{\n  "version": "5.5.7",\n  "theme": "dark",\n  "features": {\n    "ai_assistant": true,\n    "pwa_sync": true,\n    "collaboration": true\n  }\n}',
    language: 'json',
  }
];

const LANG_BY_EXTENSION: Record<string, string> = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
  ts: 'typescript', tsx: 'typescript', html: 'html', htm: 'html', css: 'css',
  scss: 'scss', less: 'less', py: 'python', json: 'json', md: 'markdown',
  sql: 'sql', yaml: 'yaml', yml: 'yaml', xml: 'xml', php: 'php', cpp: 'cpp',
  cc: 'cpp', cxx: 'cpp', h: 'cpp', c: 'c', java: 'java', go: 'go',
  rs: 'rust', rb: 'ruby', sh: 'shell', bash: 'shell', zsh: 'shell',
  toml: 'ini', ini: 'ini', txt: 'plaintext', swift: 'swift', kt: 'kotlin',
  cs: 'csharp', dockerfile: 'dockerfile', vue: 'html', svelte: 'html',
};

function languageForFile(name: string, fallback = 'plaintext'): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return LANG_BY_EXTENSION[ext] ?? fallback;
}

/** Drop records that do not look like a FileNode (older/corrupt IDB data). */
function sanitizeFiles(value: unknown): FileNode[] | null {
  if (!Array.isArray(value)) return null;
  const files = value.filter((f): f is FileNode =>
    Boolean(f) && typeof f.id === 'string' && typeof f.name === 'string' && typeof f.content === 'string'
  );
  return files.length > 0 ? files : null;
}

export function useFileSystem() {
  const [files, setFiles] = useState<FileNode[]>(DEFAULT_FILES);
  const [isLoaded, setIsLoaded] = useState(false);
  const filesRef = useRef(files);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Initialize DB and load files
  useEffect(() => {
    async function initDB() {
      try {
        const db = await openDB('nexus-workspace', 1, {
          upgrade(db) {
            db.createObjectStore('files', { keyPath: 'id' });
          },
        });

        const savedFiles = sanitizeFiles(await db.getAll('files'));
        if (savedFiles) {
          setFiles(savedFiles);
        } else {
          // Fallback to localStorage for migration
          const legacy = sanitizeFiles(safeParse(localStorage.getItem('nexus_files')));
          if (legacy) {
            setFiles(legacy);
            // Migrate to IDB
            for (const f of legacy) {
              await db.put('files', f);
            }
          }
        }
      } catch (err) {
        console.error('Failed to init IndexedDB:', err);
        // Fallback to localStorage
        const legacy = sanitizeFiles(safeParse(localStorage.getItem('nexus_files')));
        if (legacy) setFiles(legacy);
      } finally {
        setIsLoaded(true);
      }
    }
    initDB();
  }, []);

  // Sync to DB on change. Debounced so typing does not rewrite the whole
  // workspace on every keystroke, and guarded against overlapping writes.
  useEffect(() => {
    if (!isLoaded) return;

    const timer = setTimeout(() => {
      const snapshot = filesRef.current;
      void (async () => {
        try {
          const db = await openDB('nexus-workspace', 1);
          const tx = db.transaction('files', 'readwrite');
          await tx.store.clear();
          for (const f of snapshot) {
            // Don't store handles in IDB as they are not serializable across sessions easily without permission re-grant
            const { handle: _handle, ...rest } = f;
            await tx.store.put(rest);
          }
          await tx.done;

          // Also sync to localStorage as secondary backup
          try {
            localStorage.setItem('nexus_files', JSON.stringify(snapshot.map(({ handle: _h, ...rest }) => rest)));
          } catch (storageErr) {
            console.warn('localStorage backup skipped (quota exceeded?)', storageErr);
          }
        } catch (err) {
          console.error('Failed to sync to IndexedDB:', err);
        }
      })();
    }, 400);

    return () => clearTimeout(timer);
  }, [files, isLoaded]);

  const addFile = useCallback((name: string, content: string = '') => {
    const newFile: FileNode = {
      id: uuidv4(),
      name,
      content,
      originalContent: content,
      language: languageForFile(name),
    };
    setFiles(prev => [...prev, newFile]);
    return newFile;
  }, []);

  const updateFile = useCallback(async (id: string, content: string, updateOriginal = false) => {
    const file = filesRef.current.find(f => f.id === id);
    if (file?.handle) {
      try {
        const writable = await file.handle.createWritable();
        await writable.write(content);
        await writable.close();
      } catch (err) {
        console.error('Failed to sync file to local system:', err);
      }
    }

    setFiles(prev => prev.map(f => {
      if (f.id === id) {
        return {
          ...f,
          content,
          originalContent: updateOriginal ? content : (f.originalContent ?? f.content)
        };
      }
      return f;
    }));
  }, []);

  const deleteFile = useCallback((id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  }, []);

  const renameFile = useCallback((id: string, newName: string) => {
    setFiles(prev => prev.map(f => {
      if (f.id === id) {
        return { ...f, name: newName, language: languageForFile(newName, f.language) };
      }
      return f;
    }));
  }, []);

  const openDirectory = useCallback(async () => {
    if (!('showDirectoryPicker' in window)) {
      alert('File System Access API is not supported in this browser.');
      return;
    }

    try {
      // @ts-ignore
      const directoryHandle = await window.showDirectoryPicker();
      const newFiles: FileNode[] = [];

      async function readDir(handle: FileSystemDirectoryHandle, path = '') {
        // @ts-ignore
        for await (const entry of handle.values()) {
          const entryPath = path ? `${path}/${entry.name}` : entry.name;
          if (entry.kind === 'file') {
            const file = await entry.getFile();
            const content = await file.text();
            newFiles.push({
              id: uuidv4(),
              name: entryPath,
              content,
              originalContent: content,
              language: languageForFile(entry.name),
              handle: entry as FileSystemFileHandle,
            });
          } else if (entry.kind === 'directory') {
            await readDir(entry, entryPath);
          }
        }
      }

      await readDir(directoryHandle);
      if (newFiles.length > 0) {
        setFiles(newFiles);
      }
    } catch (err) {
      console.error('Failed to open directory:', err);
    }
  }, []);

  return { files, addFile, updateFile, deleteFile, renameFile, openDirectory, isLoaded };
}
