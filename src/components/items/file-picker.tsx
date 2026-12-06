import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { noticeIfTrimmed, pickDocuments, pickMedia } from '../../services/pickFiles';
import {
  FileText,
  Upload,
  Image as ImageIcon,
  Video,
  FileCode,
  Music,
  X,
} from 'lucide-react-native';
import { usePalette } from '../../hooks/usePalette';
import { MAX_ATTACHMENTS, formatBytes } from '../../utils/attachments';
import type { Palette } from '../../constants/palette';

export interface SelectedFileInfo {
  /** Set for a file the item already has, so it keeps its identity when saved again. */
  id?: string;
  uri: string;
  name: string;
  size?: number | null;
  mimeType?: string | null;
}

interface FilePickerProps {
  files: SelectedFileInfo[];
  onFilesChange: (files: SelectedFileInfo[]) => void;
  max?: number;
}

const isImageFile = (f: SelectedFileInfo) => f.mimeType?.startsWith('image') || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(f.name);
const isVideoFile = (f: SelectedFileInfo) => f.mimeType?.startsWith('video') || /\.(mp4|mov|mkv|webm)$/i.test(f.name);
const isAudioFile = (f: SelectedFileInfo) => f.mimeType?.startsWith('audio') || /\.(mp3|wav|m4a|aac)$/i.test(f.name);

function FileIcon({ file }: { file: SelectedFileInfo }) {
  if (isVideoFile(file)) return <Video size={24} color="#6366F1" />;
  if (isAudioFile(file)) return <Music size={24} color="#EC4899" />;
  if (/\.(ts|tsx|js|jsx|json|py|html|css)$/i.test(file.name)) return <FileCode size={24} color="#10B981" />;
  return <FileText size={24} color="#6366F1" />;
}

export function FilePicker({ files, onFilesChange, max = MAX_ATTACHMENTS }: FilePickerProps) {
  const colors = usePalette();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [loading, setLoading] = useState(false);
  const remaining = max - files.length;

  /** Runs a picker and adds what was chosen after the files already there, up to the limit. */
  const pickInto = async (picker: typeof pickDocuments) => {
    try {
      setLoading(true);
      const result = await picker(remaining);
      if (!result) return;
      onFilesChange([...files, ...result.files]);
      noticeIfTrimmed(result, max);
    } finally {
      setLoading(false);
    }
  };
  const handlePickDocument = () => pickInto(pickDocuments);
  const handlePickMedia = () => pickInto(pickMedia);

  const removeAt = (index: number) => onFilesChange(files.filter((_, i) => i !== index));

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel}>
          {files.length > 0 ? `FILES (${files.length}/${max}) *` : 'CHOOSE FILES OR MEDIA *'}
        </Text>
        {files.length > 1 && (
          <TouchableOpacity onPress={() => onFilesChange([])}>
            <Text style={styles.removeText}>Remove all</Text>
          </TouchableOpacity>
        )}
      </View>

      {files.map((file, index) => (
        <View key={file.id ?? `${file.uri}-${index}`} style={[styles.fileCard, index > 0 && styles.fileCardGap]}>
          {isImageFile(file) && file.uri ? (
            <View style={styles.imageWrap}>
              <Image source={{ uri: file.uri }} style={styles.thumbnailPreview} resizeMode="cover" />
            </View>
          ) : (
            <View style={styles.genericIconWrap}>
              <FileIcon file={file} />
            </View>
          )}

          <View style={styles.fileDetails}>
            <Text style={styles.fileName} numberOfLines={1}>
              {file.name}
            </Text>
            <View style={styles.metaRow}>
              {file.size ? <Text style={styles.fileSize}>{formatBytes(file.size)}</Text> : null}
              {file.mimeType ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{file.mimeType.split('/')[1]?.toUpperCase() || 'FILE'}</Text>
                </View>
              ) : null}
            </View>
          </View>

          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => removeAt(index)}
            accessibilityLabel={`Remove ${file.name}`}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <X size={16} color="#EF4444" />
          </TouchableOpacity>
        </View>
      ))}

      {files.length === 0 ? (
        <View style={styles.pickerOptionsRow}>
          <TouchableOpacity style={styles.optionBox} onPress={handlePickDocument} activeOpacity={0.7} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#6366F1" size="small" />
            ) : (
              <>
                <View style={styles.optionIconCircle}>
                  <Upload size={20} color="#6366F1" strokeWidth={2} />
                </View>
                <Text style={styles.optionTitle}>Pick Files</Text>
                <Text style={styles.optionSub}>PDF, Docs, Zip, etc.</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.optionBox} onPress={handlePickMedia} activeOpacity={0.7} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#6366F1" size="small" />
            ) : (
              <>
                <View style={[styles.optionIconCircle, { backgroundColor: '#FDF2F8' }]}>
                  <ImageIcon size={20} color="#EC4899" strokeWidth={2} />
                </View>
                <Text style={styles.optionTitle}>Photos & Videos</Text>
                <Text style={styles.optionSub}>Camera Roll / Gallery</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        remaining > 0 && (
          <View style={styles.addMoreRow}>
            <TouchableOpacity style={styles.addMoreBtn} onPress={handlePickDocument} activeOpacity={0.7} disabled={loading}>
              {loading ? <ActivityIndicator color="#6366F1" size="small" /> : <Upload size={16} color="#6366F1" />}
              <Text style={styles.addMoreText}>Add files</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.addMoreBtn} onPress={handlePickMedia} activeOpacity={0.7} disabled={loading}>
              <ImageIcon size={16} color="#EC4899" />
              <Text style={styles.addMoreText}>Add photos & videos</Text>
            </TouchableOpacity>
          </View>
        )
      )}
    </View>
  );
}

const createStyles = (c: Palette) =>
  StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  removeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
  },
  pickerOptionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  optionBox: {
    flex: 1,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: c.outlineStrong,
    backgroundColor: c.fillSoft,
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  optionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: c.text,
    marginBottom: 2,
    textAlign: 'center',
  },
  optionSub: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.card,
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: c.outline,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  imageWrap: {
    width: 54,
    height: 54,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: c.fill,
  },
  thumbnailPreview: {
    width: '100%',
    height: '100%',
  },
  genericIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: '#EEF2FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileDetails: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '700',
    color: c.text,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fileSize: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  badge: {
    backgroundColor: c.fill,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: c.textMedium,
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: c.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
  },
  fileCardGap: {
    marginTop: 8,
  },
  addMoreRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  addMoreBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: c.outlineStrong,
    backgroundColor: c.fillSoft,
    borderRadius: 14,
    paddingVertical: 12,
  },
  addMoreText: {
    fontSize: 12,
    fontWeight: '700',
    color: c.text,
  },
});
