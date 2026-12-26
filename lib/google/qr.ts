import QRCode from "qrcode";

export type QrOptions = {
  width?: number;
  margin?: number;
  color?: { dark?: string; light?: string };
};

export async function qrDataUrl(
  text: string,
  options: QrOptions = {},
): Promise<string> {
  return QRCode.toDataURL(text, options);
}

export async function qrBuffer(
  text: string,
  options: QrOptions = {},
): Promise<Buffer> {
  return QRCode.toBuffer(text, options);
}
