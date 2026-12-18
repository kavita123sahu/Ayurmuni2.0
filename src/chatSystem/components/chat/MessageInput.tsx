import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Platform,
  Keyboard,
  Image,
} from 'react-native';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { chatService } from '../../services/chatService';
import { Attachment } from '../../types/chat';
import { MaterialIcons } from '../../../common/Vector';
import { showSuccessToast } from '../../../config/Key';

interface MessageInputProps {
  onSend: (text: string, attachments?: Attachment[]) => void | Promise<void>;
  isConnected: boolean;
  isDisabled?: boolean;
  placeholder?: string;
}

type PickedFile = {
  uri: string;
  name: string;
  type: string;
  size?: number | null;
};

const THEME = '#0D614E';

/** Survives remount — blocks a second press from ever starting another send. */
let globalInputSendLock = false;

const resolveAttachmentType = (
  mimeOrName: string,
): Attachment['file_type'] => {
  const value = String(mimeOrName || '').toLowerCase();
  if (value.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic)$/i.test(value)) {
    return 'image';
  }
  if (value.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(value)) {
    return 'video';
  }
  if (value.startsWith('audio/') || /\.(mp3|wav|m4a|aac)$/i.test(value)) {
    return 'audio';
  }
  return 'document';
};

export const MessageInput: React.FC<MessageInputProps> = ({
  onSend,
  isConnected: _isRealtimeConnected = true,
  isDisabled = false,
  placeholder = 'Type a message...',
}) => {
  const [text, setText] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  const [isSending, setIsSending] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const sendGuardRef = useRef(false);

  const canInteract = !isDisabled && !isSending && !globalInputSendLock;
  const pickedFileType = pickedFile
    ? resolveAttachmentType(pickedFile.type || pickedFile.name)
    : null;

  const handlePickFile = async () => {
    if (!canInteract) return;
    try {
      const result = await pick({
        mode: 'import',
        allowMultiSelection: false,
        presentationStyle: 'fullScreen',
        type: [types.allFiles],
      });
      const file = result?.[0];
      if (!file?.uri) return;
      setPickedFile({
        uri: file.uri,
        name: file.name || `file_${Date.now()}`,
        type: file.type || 'application/octet-stream',
        size: file.size,
      });
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
        return;
      }
      console.error('File picker error:', error);
      showSuccessToast('Could not open files. Please try again.', 'error');
    }
  };

  const removePickedFile = () => setPickedFile(null);

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!canInteract || sendGuardRef.current || globalInputSendLock) return;
    if (!trimmed && !pickedFile) return;

    sendGuardRef.current = true;
    globalInputSendLock = true;
    setIsSending(true);

    const asset = pickedFile;
    const toSend = trimmed;
    setText('');
    setPickedFile(null);
    Keyboard.dismiss();

    try {
      if (!asset) {
        await Promise.resolve(onSend(toSend));
      } else {
        const url = await chatService.uploadAttachment(
          asset.uri,
          asset.name || 'file',
        );
        const attachment: Attachment = {
          file_url: url,
          file_type: resolveAttachmentType(asset.type || asset.name),
          file_name: asset.name || 'file',
        };
        await Promise.resolve(onSend(toSend, [attachment]));
      }
    } catch (error) {
      console.error('Send failed:', error);
      setText(toSend);
      if (asset) setPickedFile(asset);
    } finally {
      sendGuardRef.current = false;
      globalInputSendLock = false;
      setIsSending(false);
    }
  };

  const hasContent = !!text.trim() || !!pickedFile;

  return (
    <View style={styles.container}>
      {pickedFile ? (
        <View style={styles.previewRow}>
          {pickedFileType === 'image' ? (
            <View style={styles.previewImageWrap}>
              <Image source={{ uri: pickedFile.uri }} style={styles.previewImage} />
              <TouchableOpacity
                style={styles.previewRemove}
                onPress={removePickedFile}
                disabled={isSending}
              >
                <MaterialIcons name="close" size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.previewFile}>
              <MaterialIcons name="insert-drive-file" size={18} color={THEME} />
              <Text style={styles.previewFileName} numberOfLines={1}>
                {pickedFile.name}
              </Text>
              <TouchableOpacity
                onPress={removePickedFile}
                disabled={isSending}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialIcons name="close" size={16} color="#6B7280" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : null}

      <View style={styles.inputContainer}>
        <TouchableOpacity
          onPress={handlePickFile}
          disabled={!canInteract}
          style={[styles.iconButton, !canInteract && styles.iconDisabled]}
          activeOpacity={0.7}
        >
          <MaterialIcons name="attachment" size={20} color="#6B7280" />
        </TouchableOpacity>

        <View style={styles.inputWrapper}>
          <TextInput
            ref={inputRef}
            value={text}
            onChangeText={setText}
            placeholder={placeholder}
            placeholderTextColor="#9CA3AF"
            editable={canInteract}
            multiline
            blurOnSubmit={false}
            textAlignVertical="top"
            style={[styles.input, !canInteract && styles.inputDisabled]}
            returnKeyType="default"
          />
        </View>

        <TouchableOpacity
          onPress={handleSend}
          disabled={!hasContent || !canInteract}
          style={[
            styles.sendButton,
            hasContent && canInteract
              ? styles.sendButtonActive
              : styles.sendButtonDisabled,
          ]}
          activeOpacity={0.7}
        >
          {isSending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <MaterialIcons name="send" size={18} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  previewImageWrap: {
    width: 64,
    height: 64,
  },
  previewImage: {
    width: 64,
    height: 64,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  previewFile: {
    maxWidth: '92%',
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewFileName: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: '#1F2937',
  },
  previewRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#00000099',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    minHeight: 48,
    paddingVertical: 4,
  },
  inputWrapper: {
    flex: 1,
    marginHorizontal: 8,
    justifyContent: 'center',
  },
  input: {
    maxHeight: 100,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 22,
    fontSize: 15,
    lineHeight: 20,
    color: '#1F2937',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    includeFontPadding: false,
  },
  inputDisabled: {
    opacity: 0.5,
    backgroundColor: '#F9FAFB',
    backgroundColor: '#F9FAFB',
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  iconDisabled: { opacity: 0.4 },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonActive: { backgroundColor: THEME },
  sendButtonDisabled: { backgroundColor: '#E5E7EB' },
});
