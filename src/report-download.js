import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read report file'));
    reader.readAsDataURL(blob);
  });
}

function browserDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function download(blob, name) {
  const isNative = Capacitor.isNativePlatform();
  if (!isNative) {
    browserDownload(blob, name);
    return;
  }

  const base64 = await blobToBase64(blob);
  const path = 'XCard/Reports/' + name;
  await Filesystem.writeFile({
    path,
    data: base64,
    directory: Directory.Cache,
    recursive: true
  });
  const result = await Filesystem.getUri({
    path,
    directory: Directory.Cache
  });
  await Share.share({
    title: name,
    url: result.uri,
    dialogTitle: 'Save or share your XCard statement'
  });
}

window.XReportDownload = { download };
