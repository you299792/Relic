import { MAX_FILE_BYTES, getAttachments, isTooLarge } from '../src/utils/attachments';
import type { RelicItem } from '../src/types/models';

describe('file size limit', () => {
  it('accepts a file at the limit and rejects one over it', () => {
    expect(isTooLarge(MAX_FILE_BYTES)).toBe(false);
    expect(isTooLarge(MAX_FILE_BYTES + 1)).toBe(true);
  });
});

describe('items saved before multiple files', () => {
  it('reads the single file as a list of one', () => {
    const old = { id: 'a', category: 'file', title: 'Doc', fileUri: 'file:///doc.pdf', fileName: 'doc.pdf' };
    expect(getAttachments(old as RelicItem)).toMatchObject([{ uri: 'file:///doc.pdf', name: 'doc.pdf' }]);
  });
});
