// Source headers belong to the uploaded workbook and can differ from the UI locale.
export function singlePhotoHeader(headers: string[]): string | undefined {
  const matches = headers.filter(header =>
    /^(?:фото|зображення|фотографії|картинка|images?|photos?|image urls?|imageurls)$/i.test(header.replace(/^\[[A-Z]+\]\s*/i, '').trim()));
  return matches.length === 1 ? matches[0] : undefined;
}
