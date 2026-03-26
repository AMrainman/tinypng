import React, { useState, useCallback, useEffect } from 'react';
import { UploadCloud, Settings, Download, X, FileImage, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatBytes } from './utils/format';
import { compressImage } from './utils/compress';
import { ImageFile, CompressionSettings } from './types';

export default function App() {
  const [images, setImages] = useState<ImageFile[]>([]);
  const [settings, setSettings] = useState<CompressionSettings>({
    maxSizeMB: 1,
    maxWidthOrHeight: 1920,
    quality: 0.8,
    convertToWebP: false,
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [globalShortcut, setGlobalShortcut] = useState('Ctrl+Alt+T');
  const [shortcutInput, setShortcutInput] = useState('');
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
  const [shortcutError, setShortcutError] = useState('');

  // 获取当前快捷键
  useEffect(() => {
    const electronAPI = (window as any).require?.('electron')?.ipcRenderer;
    if (electronAPI) {
      electronAPI.invoke('get-shortcut').then((shortcut: string) => {
        // 转换显示格式: CommandOrControl -> Ctrl (Windows) 或 Cmd (Mac)
        const display = shortcut
          .replace('CommandOrControl', 'Ctrl')
          .replace(/\+/g, '+');
        setGlobalShortcut(display);
      });
    }
  }, []);

  // Simulate global shortcut within the app
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 如果正在录制快捷键
      if (isRecordingShortcut) {
        e.preventDefault();
        e.stopPropagation();

        const modifiers: string[] = [];
        if (e.ctrlKey || e.metaKey) modifiers.push('CommandOrControl');
        if (e.altKey) modifiers.push('Alt');
        if (e.shiftKey) modifiers.push('Shift');

        // 获取按键
        let key = e.key.toUpperCase();
        if (key === ' ') key = 'Space';
        if (key === 'ESCAPE') {
          setIsRecordingShortcut(false);
          return;
        }
        if (['CONTROL', 'ALT', 'SHIFT', 'META'].includes(key)) return;

        if (modifiers.length > 0) {
          const shortcut = [...modifiers, key].join('+');
          setShortcutInput(shortcut.replace('CommandOrControl', 'Ctrl'));
          setIsRecordingShortcut(false);
        }
        return;
      }

      // Cmd/Ctrl + K to toggle settings
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSettingsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRecordingShortcut]);

  // 保存快捷键
  const saveShortcut = async () => {
    if (!shortcutInput) return;

    const electronAPI = (window as any).require?.('electron')?.ipcRenderer;
    if (!electronAPI) return;

    // 转换格式: Ctrl -> CommandOrControl
    const electronShortcut = shortcutInput
      .replace('Ctrl', 'CommandOrControl')
      .replace('Cmd', 'CommandOrControl');

    // 先验证
    const validation = await electronAPI.invoke('validate-shortcut', electronShortcut);
    if (!validation.valid) {
      setShortcutError(validation.error);
      return;
    }

    // 保存
    const result = await electronAPI.invoke('set-shortcut', electronShortcut);
    if (result.success) {
      setGlobalShortcut(shortcutInput);
      setShortcutInput('');
      setShortcutError('');
    } else {
      setShortcutError(result.error);
    }
  };

  // 重置为默认快捷键
  const resetShortcut = async () => {
    const electronAPI = (window as any).require?.('electron')?.ipcRenderer;
    if (!electronAPI) return;

    const result = await electronAPI.invoke('set-shortcut', 'CommandOrControl+Alt+T');
    if (result.success) {
      setGlobalShortcut('Ctrl+Alt+T');
      setShortcutInput('');
      setShortcutError('');
    }
  };

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    const newImages: ImageFile[] = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .map((file) => ({
        id: Math.random().toString(36).substring(7),
        originalFile: file,
        originalSize: file.size,
        status: 'pending',
        progress: 0,
      }));

    setImages((prev) => [...newImages, ...prev]);

    // Process each file
    for (const img of newImages) {
      setImages((prev) =>
        prev.map((p) =>
          p.id === img.id ? { ...p, status: 'compressing' } : p
        )
      );

      try {
        // Simulate progress since WASM doesn't easily report it
        let progressInterval = setInterval(() => {
          setImages((prev) =>
            prev.map((p) =>
              p.id === img.id && p.progress < 90 ? { ...p, progress: p.progress + 10 } : p
            )
          );
        }, 100);

        const compressedFile = await compressImage(img.originalFile, {
          maxWidthOrHeight: settings.maxWidthOrHeight,
          quality: settings.quality,
          convertToWebP: settings.convertToWebP,
        });

        clearInterval(progressInterval);

        setImages((prev) =>
          prev.map((p) =>
            p.id === img.id
              ? {
                  ...p,
                  compressedFile,
                  compressedSize: compressedFile.size,
                  status: 'done',
                  progress: 100,
                }
              : p
          )
        );
      } catch (error) {
        console.error('Compression error:', error);
        setImages((prev) =>
          prev.map((p) =>
            p.id === img.id
              ? { ...p, status: 'error', error: 'Compression failed' }
              : p
          )
        );
      }
    }
  }, [settings]);

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files);
    }
    // Reset input so the same file can be selected again
    e.target.value = '';
  };

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const downloadImage = async (img: ImageFile) => {
    if (!img.compressedFile) return;

    let fileName = `compressed_${img.originalFile.name}`;
    if (img.compressedFile.type === 'image/webp' && !fileName.toLowerCase().endsWith('.webp')) {
      fileName = fileName.replace(/\.[^/.]+$/, ".webp");
    } else if (img.compressedFile.type === 'image/jpeg' && !fileName.toLowerCase().endsWith('.jpg') && !fileName.toLowerCase().endsWith('.jpeg')) {
      fileName = fileName.replace(/\.[^/.]+$/, ".jpg");
    }

    // 检查是否在 Electron 环境中
    const electronAPI = (window as any).require?.('electron')?.ipcRenderer;

    let success = false;

    if (electronAPI) {
      try {
        const arrayBuffer = await img.compressedFile.arrayBuffer();
        const result = await electronAPI.invoke('save-file', {
          name: fileName,
          buffer: arrayBuffer
        });

        if (result.canceled) {
          return;
        }

        if (result.success) {
          success = true;
        } else {
          console.error('Save failed:', result.error);
          alert('保存失败: ' + result.error);
        }
      } catch (e) {
        console.error('Download error:', e);
      }
    } else {
      // 浏览器环境，使用传统下载方式
      const url = URL.createObjectURL(img.compressedFile);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      success = true;
    }

    // 标记为已下载
    if (success) {
      setImages((prev) =>
        prev.map((p) =>
          p.id === img.id ? { ...p, downloaded: true } : p
        )
      );
    }
  };

  const downloadAll = async () => {
    for (const img of images) {
      if (img.status === 'done') {
        await downloadImage(img);
        // 添加小延迟避免同时触发多个保存对话框
        await new Promise(r => setTimeout(r, 100));
      }
    }
  };

  const totalSaved = images.reduce((acc, img) => {
    if (img.status === 'done' && img.compressedSize) {
      return acc + (img.originalSize - img.compressedSize);
    }
    return acc;
  }, 0);

  if (isHidden) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center">
        <div className="bg-stone-900/80 backdrop-blur text-white px-4 py-2 rounded-full text-sm font-medium shadow-lg animate-pulse">
          App hidden. Press {globalShortcut} to show.
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-stone-50 text-stone-900 font-sans selection:bg-emerald-200"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Header */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-sm">
              T
            </div>
            <h1 className="text-xl font-bold tracking-tight">TinyPNG</h1>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-full transition-colors cursor-pointer"
              title="Settings (Cmd/Ctrl + K)"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-12">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="text-6xl mb-6 inline-block animate-bounce">🐼</div>
          <h2 className="text-4xl md:text-5xl font-extrabold tracking-tight mb-4">
            Smart WebP, PNG and JPEG compression
          </h2>
          <p className="text-lg text-stone-500 max-w-2xl mx-auto">
            More than 1 billion WebP, PNG and JPEG images optimized and still counting!
            Drop your files below to compress them instantly in your browser.
          </p>
        </div>

        {/* Dropzone */}
        <div
          className={`relative border-2 border-dashed rounded-3xl p-12 text-center transition-all duration-200 ease-in-out ${
            isDragging
              ? 'border-emerald-500 bg-emerald-50 scale-[1.02]'
              : 'border-stone-300 bg-white hover:border-emerald-400 hover:bg-stone-50'
          }`}
        >
          <input
            type="file"
            multiple
            accept="image/png, image/jpeg, image/webp"
            onChange={handleFileInput}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <div className="flex flex-col items-center justify-center pointer-events-none">
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-6 shadow-sm">
              <UploadCloud className="w-10 h-10" />
            </div>
            <h3 className="text-2xl font-bold mb-2">Drop your WebP, PNG or JPEG files here!</h3>
            <p className="text-stone-500">Up to 20 images, max 5 MB each.</p>
          </div>
        </div>

        {/* Results */}
        {images.length > 0 && (
          <div className="mt-16">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-2xl font-bold">Compressed Images</h3>
              <div className="flex items-center gap-4">
                {totalSaved > 0 && (
                  <span className="text-emerald-600 font-medium bg-emerald-50 px-3 py-1 rounded-full text-sm">
                    Saved {formatBytes(totalSaved)}
                  </span>
                )}
                <button
                  onClick={downloadAll}
                  className="flex items-center gap-2 bg-stone-900 text-white px-4 py-2 rounded-full font-medium hover:bg-stone-800 transition-colors shadow-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download All
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
              <ul className="divide-y divide-stone-100">
                <AnimatePresence>
                  {images.map((img) => (
                    <motion.li
                      key={img.id}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="p-4 flex items-center gap-4 hover:bg-stone-50 transition-colors"
                    >
                      <div className="w-12 h-12 bg-stone-100 rounded-lg flex items-center justify-center text-stone-400 shrink-0">
                        {img.compressedFile ? (
                          <img
                            src={URL.createObjectURL(img.compressedFile)}
                            alt=""
                            className="w-full h-full object-cover rounded-lg"
                          />
                        ) : (
                          <FileImage className="w-6 h-6" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-stone-900 truncate">{img.originalFile.name}</p>
                        <div className="flex items-center gap-3 text-sm text-stone-500 mt-1">
                          <span>{formatBytes(img.originalSize)}</span>
                          {img.status === 'done' && img.compressedSize && (
                            <>
                              <span className="text-stone-300">&rarr;</span>
                              <span className="text-emerald-600 font-medium">{formatBytes(img.compressedSize)}</span>
                              <span className="text-stone-300">&rarr;</span>
                              <span className="text-emerald-600 font-medium">
                                -{Math.round((1 - img.compressedSize / img.originalSize) * 100)}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        {img.status === 'compressing' && (
                          <div className="flex items-center gap-2 text-stone-500">
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span className="text-sm font-medium">{Math.round(img.progress)}%</span>
                          </div>
                        )}
                        {img.status === 'error' && (
                          <div className="flex items-center gap-2 text-red-500" title={img.error}>
                            <AlertCircle className="w-5 h-5" />
                          </div>
                        )}
                        {img.status === 'done' && (
                          <button
                            onClick={() => downloadImage(img)}
                            className={`p-2 rounded-full transition-all duration-200 cursor-pointer ${
                              img.downloaded
                                ? 'bg-emerald-100 text-emerald-600'
                                : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50'
                            }`}
                            title={img.downloaded ? 'Downloaded' : 'Download'}
                          >
                            {img.downloaded ? (
                              <CheckCircle className="w-5 h-5" />
                            ) : (
                              <Download className="w-5 h-5" />
                            )}
                          </button>
                        )}
                        <button
                          onClick={() => removeImage(img.id)}
                          className="text-stone-400 hover:text-stone-600 p-2 hover:bg-stone-100 rounded-full transition-colors cursor-pointer"
                          title="Remove"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          </div>
        )}
      </main>

      {/* Settings Modal */}
      <AnimatePresence>
        {isSettingsOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSettingsOpen(false)}
              className="fixed inset-0 bg-stone-900/20 backdrop-blur-sm z-40"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md bg-white rounded-3xl shadow-xl z-50 overflow-hidden"
            >
              <div className="p-6 border-b border-stone-100 flex items-center justify-between">
                <h3 className="text-xl font-bold">Settings</h3>
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="p-2 text-stone-400 hover:text-stone-600 hover:bg-stone-100 rounded-full transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-6">
                <div>
                  <label className="block text-sm font-medium text-stone-700 mb-2">
                    Max File Size (MB)
                  </label>
                  <input
                    type="range"
                    min="0.1"
                    max="5"
                    step="0.1"
                    value={settings.maxSizeMB}
                    onChange={(e) => setSettings({ ...settings, maxSizeMB: parseFloat(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                  <div className="text-right text-sm text-stone-500 mt-1">{settings.maxSizeMB} MB</div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-700 mb-2">
                    Max Width / Height (px)
                  </label>
                  <input
                    type="number"
                    value={settings.maxWidthOrHeight}
                    onChange={(e) => setSettings({ ...settings, maxWidthOrHeight: parseInt(e.target.value) || 1920 })}
                    className="w-full px-4 py-2 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-stone-700 mb-2">
                    Compression Quality
                  </label>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={settings.quality}
                    onChange={(e) => setSettings({ ...settings, quality: parseFloat(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                  <div className="text-right text-sm text-stone-500 mt-1">{Math.round(settings.quality * 100)}%</div>
                </div>

                <label className="flex items-center gap-3 p-3 border border-stone-200 rounded-xl cursor-pointer hover:bg-stone-50 transition-colors">
                  <input
                    type="checkbox"
                    checked={settings.convertToWebP}
                    onChange={(e) => setSettings({ ...settings, convertToWebP: e.target.checked })}
                    className="w-5 h-5 text-emerald-500 rounded border-stone-300 focus:ring-emerald-500"
                  />
                  <div>
                    <div className="text-sm font-medium text-stone-900">Convert to WebP</div>
                    <div className="text-xs text-stone-500">Massively reduces PNG size by converting to WebP</div>
                  </div>
                </label>

                {/* 快捷键设置 */}
                <div className="bg-stone-50 p-4 rounded-xl border border-stone-100">
                  <h4 className="text-sm font-bold text-stone-900 mb-3">Toggle Window Shortcut</h4>

                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex-1">
                      <div className="text-xs text-stone-500 mb-1">Current:</div>
                      <kbd className="px-2 py-1 bg-white border border-stone-200 rounded text-stone-700 font-mono text-sm">
                        {globalShortcut}
                      </kbd>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setIsRecordingShortcut(true);
                          setShortcutInput('');
                          setShortcutError('');
                        }}
                        className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                          isRecordingShortcut
                            ? 'bg-emerald-500 text-white'
                            : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {isRecordingShortcut ? 'Press shortcut keys...' : 'Record New Shortcut'}
                      </button>
                      <button
                        onClick={resetShortcut}
                        className="px-3 py-2 rounded-lg text-sm font-medium bg-white border border-stone-200 text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>

                    {shortcutInput && !isRecordingShortcut && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-stone-500">New:</span>
                        <kbd className="px-2 py-1 bg-emerald-50 border border-emerald-200 rounded text-emerald-700 font-mono text-sm">
                          {shortcutInput}
                        </kbd>
                        <button
                          onClick={saveShortcut}
                          className="px-2 py-1 bg-emerald-500 text-white rounded text-xs font-medium hover:bg-emerald-600 transition-colors cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    )}

                    {shortcutError && (
                      <p className="text-xs text-red-500">{shortcutError}</p>
                    )}

                    <p className="text-xs text-stone-400">
                      Press modifier keys (Ctrl/Alt/Shift) + a key. ESC to cancel.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
