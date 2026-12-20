const { parseConnectionString, generateStoredName } = require('../src/services/storage.service');

describe('Storage helpers', () => {
  test('parseConnectionString extracts AccountName and AccountKey cleanly', () => {
    const conn =
      'DefaultEndpointsProtocol=https;AccountName=snapnotesdemo;AccountKey=abc123==;EndpointSuffix=core.windows.net';
    const parsed = parseConnectionString(conn);
    expect(parsed.AccountName).toBe('snapnotesdemo');
    expect(parsed.AccountKey).toBe('abc123==');
    expect(parsed.EndpointSuffix).toBe('core.windows.net');
  });

  test('generateStoredName creates random names with safe canonical extensions', () => {
    const pngName = generateStoredName('image/png');
    const jpgName = generateStoredName('image/jpeg');
    const pdfName = generateStoredName('application/pdf');

    expect(pngName).toMatch(/^\d+-[a-f0-9]{32}\.png$/);
    expect(jpgName).toMatch(/^\d+-[a-f0-9]{32}\.jpg$/);
    expect(pdfName).toMatch(/^\d+-[a-f0-9]{32}\.pdf$/);
    expect(generateStoredName('image/png')).not.toBe(pngName);
  });
});
