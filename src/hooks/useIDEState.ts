import { useState, useEffect, useCallback, useRef } from 'react';
import { ActivityType } from '../components/ActivityBar';
import { safeJsonParse } from '../lib/utils';
import { loadApiKeys, saveApiKeys } from '../services/credentialStore';

export type UIMode = 'legacy' | 'beginner' | 'vscode';

export function useIDEState(files: any[]) {
  const [activeFileId, setActiveFileId] = useState<string | null>(files[0]?.id || null);
  const [openFileIds, setOpenFileIds] = useState<string[]>(files[0] ? [files[0].id] : []);
  const [activeActivity, setActiveActivity] = useState<ActivityType>('explorer');
  const [showSidebar, setShowSidebar] = useState(true);
  const [showAI, setShowAI] = useState(false);
  const [isAiMaximized, setIsAiMaximized] = useState(false);
  const [showVibeGraph, setShowVibeGraph] = useState(false);
  const [showMinecraftScripts, setShowMinecraftScripts] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [showTerminal, setShowTerminal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [isTouchMode, setIsTouchMode] = useState(() => localStorage.getItem('nexus_touch_mode') === 'true');
  const [uiMode, setUiMode] = useState<UIMode>(() => {
    // Backward compatibility: if old key exists, migrate it
    const oldBeginnerUI = localStorage.getItem('nexus_beginner_ui');
    if (oldBeginnerUI === 'true') {
      localStorage.removeItem('nexus_beginner_ui');
      localStorage.setItem('nexus_ui_mode', 'beginner');
      return 'beginner';
    }
    return (localStorage.getItem('nexus_ui_mode') as UIMode) || 'legacy';
  });
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const [diffData, setDiffData] = useState<{ original: string, modified: string, fileId: string } | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [mermaidChart, setMermaidChart] = useState<string | null>(null);
  const [isZenMode, setIsZenMode] = useState(false);
  const [gitBranch, setGitBranch] = useState<string | null>(null);
  const [gitRepoName, setGitRepoName] = useState<string | null>(null);

  // Computed boolean for backward compatibility
  const useBeginnerUI = uiMode === 'beginner';

  const toggleZenMode = useCallback(() => {
    if (!isZenMode) {
      setShowSidebar(false);
      setShowTerminal(false);
      setShowAI(false);
      setShowPreview(false);
    } else {
      setShowSidebar(true);
      setShowPreview(true);
    }
    setIsZenMode(!isZenMode);
  }, [isZenMode]);

  const toggleTouchMode = useCallback(() => {
    setIsTouchMode(prev => !prev);
  }, []);

  const apiKeysLoadedRef = useRef(false);
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({
    gemini: '',
    openai: '',
    anthropic: '',
  });

  useEffect(() => {
    let cancelled = false;
    loadApiKeys()
      .then((saved) => {
        if (!cancelled && saved) {
          setApiKeys((previous) => ({ ...previous, ...saved }));
        }
      })
      .finally(() => {
        apiKeysLoadedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [githubToken, setGithubToken] = useState(() => localStorage.getItem('nexus_github_token') || '');
  const [githubClientId, setGithubClientId] = useState(() => localStorage.getItem('nexus_github_client_id') || '');
  const [githubClientSecret, setGithubClientSecret] = useState(() => localStorage.getItem('nexus_github_client_secret') || '');

  const [selectedAIProvider, setSelectedAIProvider] = useState(() => localStorage.getItem('nexus_selected_ai') || 'gemini');
  const [selectedModels, setSelectedModels] = useState<Record<string, string>>(() => {
    const saved = safeJsonParse<Record<string, string> | null>(localStorage.getItem('nexus_selected_models'), null);
    if (saved && typeof saved === 'object') {
      // Retired preview IDs would make every AI request fail; upgrade them.
      if (saved.gemini === 'gemini-2.5-pro-preview-06-05') saved.gemini = 'gemini-2.5-pro';
      return saved;
    }
    return {
      gemini: 'gemini-2.5-pro',
      openai: 'gpt-4o',
      anthropic: 'claude-sonnet-4-20250514',
      xai: 'grok-3',
      mistral: 'mistral-large-latest',
      deepseek: 'deepseek-chat',
      alibaba: 'qwen-max',
      groq: 'llama-3.3-70b-versatile',
      cohere: 'command-r-plus-08-2024',
      perplexity: 'sonar-pro',
      together: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      ollama: 'llama3.2',
    };
  });

  useEffect(() => {
    localStorage.setItem('nexus_touch_mode', isTouchMode.toString());
  }, [isTouchMode]);

  useEffect(() => {
    localStorage.setItem('nexus_ui_mode', uiMode);
  }, [uiMode]);

  useEffect(() => {
    // Do not overwrite the encrypted store with the empty initial state before
    // decryption finishes.
    if (!apiKeysLoadedRef.current) return;
    void saveApiKeys(apiKeys);
  }, [apiKeys]);

  useEffect(() => {
    localStorage.setItem('nexus_selected_ai', selectedAIProvider);
  }, [selectedAIProvider]);

  useEffect(() => {
    localStorage.setItem('nexus_selected_models', JSON.stringify(selectedModels));
  }, [selectedModels]);

  useEffect(() => {
    localStorage.setItem('nexus_github_token', githubToken);
  }, [githubToken]);

  useEffect(() => {
    localStorage.setItem('nexus_github_client_id', githubClientId);
  }, [githubClientId]);

  useEffect(() => {
    localStorage.setItem('nexus_github_client_secret', githubClientSecret);
  }, [githubClientSecret]);

  const handleSelectFile = useCallback((id: string) => {
    setActiveFileId(id);
    setActiveFolder(null);
    if (!openFileIds.includes(id)) {
      setOpenFileIds(prev => [...prev, id]);
    }
  }, [openFileIds]);

  const closeFile = useCallback((id: string) => {
    const newOpenFiles = openFileIds.filter(fid => fid !== id);
    setOpenFileIds(newOpenFiles);
    if (activeFileId === id) {
      setActiveFileId(newOpenFiles[newOpenFiles.length - 1] || null);
    }
  }, [openFileIds, activeFileId]);

  const setApiKey = useCallback((provider: string, key: string) => {
    setApiKeys(prev => ({ ...prev, [provider]: key }));
  }, []);

  return {
    activeFileId, setActiveFileId,
    openFileIds, setOpenFileIds,
    activeActivity, setActiveActivity,
    showSidebar, setShowSidebar,
    showAI, setShowAI,
    isAiMaximized, setIsAiMaximized,
    showVibeGraph, setShowVibeGraph,
    showMinecraftScripts, setShowMinecraftScripts,
    showPreview, setShowPreview,
    showTerminal, setShowTerminal,
    showSettings, setShowSettings,
    activeFolder, setActiveFolder,
    isTouchMode, setIsTouchMode,
    toggleTouchMode,
    uiMode, setUiMode,
    useBeginnerUI,
    sessionId, setSessionId,
    hostedUrl, setHostedUrl,
    diffData, setDiffData,
    isCommandPaletteOpen, setIsCommandPaletteOpen,
    mermaidChart, setMermaidChart,
    isZenMode, toggleZenMode, setIsZenMode,
    apiKeys, setApiKeys,
    setApiKey,
    githubToken, setGithubToken,
    githubClientId, setGithubClientId,
    githubClientSecret, setGithubClientSecret,
    selectedAIProvider, setSelectedAIProvider,
    selectedModels, setSelectedModels,
    handleSelectFile,
    closeFile,
    gitBranch, setGitBranch,
    gitRepoName, setGitRepoName
  };
}
