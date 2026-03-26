export interface ImageFile {
  id: string;
  originalFile: File;
  originalSize: number;
  compressedFile?: File;
  compressedSize?: number;
  status: 'pending' | 'compressing' | 'done' | 'error';
  progress: number;
  error?: string;
  downloaded?: boolean;
}

export interface CompressionSettings {
  maxSizeMB: number;
  maxWidthOrHeight: number;
  quality: number;
  convertToWebP: boolean;
}
