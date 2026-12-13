// Backup rules plugin (A44): the generated XML includes only the SQLite folder with client-side
// encryption, and the manifest attributes point at it.
import {
  DATA_EXTRACTION_RULES_XML,
  FULL_BACKUP_CONTENT_XML,
  MANIFEST_ATTRIBUTES,
  SQLITE_BACKUP_PATH,
} from '../../plugins/withBackupRules';

const includes = (xml: string) => [...xml.matchAll(/<include\b[^>]*>/g)].map((m) => m[0]);
const stripComments = (xml: string) => xml.replace(/<!--[\s\S]*?-->/g, '');

describe('withBackupRules', () => {
  it('Android 11 and lower: one include, the SQLite folder, client-side encryption', () => {
    expect(SQLITE_BACKUP_PATH).toBe('SQLite/');
    const inc = includes(FULL_BACKUP_CONTENT_XML);
    expect(inc).toHaveLength(1);
    expect(inc[0]).toContain('domain="file"');
    expect(inc[0]).toContain('path="SQLite/"');
    expect(inc[0]).toContain('requireFlags="clientSideEncryption"');
    expect(FULL_BACKUP_CONTENT_XML).not.toContain('<exclude');
  });

  it('Android 12+: cloud backup needs encryption; both sections include only the SQLite folder', () => {
    const xml = stripComments(DATA_EXTRACTION_RULES_XML);
    expect(xml).toContain('<cloud-backup disableIfNoEncryptionCapabilities="true">');
    const inc = includes(xml);
    expect(inc).toHaveLength(2);
    for (const i of inc) expect(i).toContain('path="SQLite/"');
    expect(inc[0]).toContain('requireFlags="clientSideEncryption"');
  });

  it('never names diagnostics, undo snapshots, exports or caches', () => {
    for (const xml of [DATA_EXTRACTION_RULES_XML, FULL_BACKUP_CONTENT_XML].map(stripComments)) {
      expect(xml).not.toMatch(/diagnostics|undo|exports|cache|domain="(root|sharedpref|external|database)"/i);
      expect([...xml.matchAll(/path="([^"]*)"/g)].every((m) => m[1] === 'SQLite/')).toBe(true);
    }
  });

  it('sets allowBackup and points the manifest at both files', () => {
    expect(MANIFEST_ATTRIBUTES).toEqual({
      'android:allowBackup': 'true',
      'android:dataExtractionRules': '@xml/data_extraction_rules',
      'android:fullBackupContent': '@xml/backup_rules',
    });
  });
});
