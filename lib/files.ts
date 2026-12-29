import { readWord } from './api';

type Progress = (message: string) => void;

/** Files are read here, in the browser, so only text is sent and file size does not matter. */
export async function readFile(file: File, onProgress: Progress): Promise<string> {
  const name = file.name.toLowerCase();
  let text: string;
  if (name.endsWith('.pdf')) text = await readPdf(file, onProgress);
  else if (name.endsWith('.docx')) text = (await readWord(await withoutPictures(file))).text;
  else if (name.endsWith('.txt') || name.endsWith('.md')) text = await readPlain(file);
  else throw new Error('Choose a PDF, Word (.docx), TXT or MD file.');
  if (!text.trim()) {
    throw new Error(name.endsWith('.pdf') ? 'No text was found in this PDF. It may be a scan. Paste the text instead.' : 'This file is empty.');
  }
  return text;
}

async function readPlain(file: File) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error('This file is not plain text. Save it as UTF-8 and try again.');
  }
}

async function readPdf(file: File, onProgress: Progress) {
  // The legacy build also runs on older phones.
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const document = await task.promise;
    const pages: string[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      onProgress(`Reading page ${number} of ${document.numPages}…`);
      const page = await document.getPage(number);
      // Safari cannot loop over a stream with "for await", which getTextContent() needs.
      const reader = page.streamTextContent().getReader();
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const item of value.items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
      }
      pages.push(text);
      page.cleanup();
    }
    // Form feeds mark the pages, so the server can remove page numbers and repeated headers.
    return pages.some((page) => page.trim()) ? `${pages.join('\f')}\f` : '';
  } catch (problem) {
    if ((problem as Error)?.name === 'PasswordException') throw new Error('This PDF has a password. Remove it and upload the file again.');
    throw new Error('This PDF could not be read. Try saving it again, or paste the text.');
  } finally {
    void task.destroy();
  }
}

/** Word files are mostly pictures. Empty them, so only the text is uploaded. */
async function withoutPictures(file: File): Promise<File> {
  const { unzipSync, zipSync } = await import('fflate');
  try {
    const parts = unzipSync(new Uint8Array(await file.arrayBuffer()));
    for (const name of Object.keys(parts)) if (/^word\/(media|embeddings|fonts)\//.test(name)) parts[name] = new Uint8Array();
    return new File([zipSync(parts) as Uint8Array<ArrayBuffer>], file.name);
  } catch {
    throw new Error('This Word file could not be read. Save it again as .docx, or paste the text.');
  }
}
