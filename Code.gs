/**
 * Ekspertiz Foto Yükleme - Sunucu (Google Apps Script)
 * PWA uygulaması buraya POST ile foto gönderir.
 * Fotolar Drive'da "Ekspertiz Fotoğrafları / <dosya adı>" klasörüne 001, 002... sırasıyla kaydolur.
 * Açıklamalar "Foto Listesi" tablosuna yazılır.
 *
 * ERISIM_KODU: uygulamaya ilk kurulumda girilen gizli kod. İstersen değiştir,
 * ama uygulamadaki kodla aynı olmalı. Kodu başkalarına verme.
 */

const ERISIM_KODU = 'cWk59DQnetBew72e';
const KOK_KLASOR_ADI = 'Ekspertiz Fotoğrafları';
const TABLO_ADI = 'Foto Listesi';

function doGet() {
  return ContentService.createTextOutput('Foto servisi çalışıyor');
}

function doPost(e) {
  let cevap;
  try {
    const p = JSON.parse(e.postData.contents);
    if (p.kod !== ERISIM_KODU) {
      cevap = { ok: false, hata: 'yetki' };
    } else if (p.islem === 'test') {
      cevap = { ok: true };
    } else {
      cevap = yukle_(p);
    }
  } catch (err) {
    cevap = { ok: false, hata: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(cevap))
    .setMimeType(ContentService.MimeType.JSON);
}

function kokKlasor_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('KOK_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) {}
  }
  const it = DriveApp.getFoldersByName(KOK_KLASOR_ADI);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(KOK_KLASOR_ADI);
  props.setProperty('KOK_ID', f.getId());
  return f;
}

function tablo_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('TABLO_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id).getSheets()[0]; } catch (e) {}
  }
  const ss = SpreadsheetApp.create(TABLO_ADI);
  const sh = ss.getSheets()[0];
  sh.appendRow(['Tarih', 'Dosya', 'Sıra', 'Foto adı', 'Açıklama', 'Çeken', 'Bağlantı']);
  sh.setFrozenRows(1);
  DriveApp.getFileById(ss.getId()).moveTo(kokKlasor_());
  props.setProperty('TABLO_ID', ss.getId());
  return sh;
}

function temizAd_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function dosyaKlasoru_(dosyaAdi) {
  const ad = temizAd_(dosyaAdi);
  if (!ad) throw new Error('Dosya adı boş');
  const kok = kokKlasor_();
  const it = kok.getFoldersByName(ad);
  return it.hasNext() ? it.next() : kok.createFolder(ad);
}

function uzanti_(mime, ad) {
  if (/jpe?g/i.test(mime)) return 'jpg';
  if (/png/i.test(mime)) return 'png';
  if (/heic|heif/i.test(mime)) return 'heic';
  const m = /\.([a-z0-9]+)$/i.exec(ad || '');
  return m ? m[1].toLowerCase() : 'jpg';
}

/**
 * p = { dosya, kisi, id, ad, mime, veri (base64), aciklama }
 * Aynı id ile tekrar gelirse (bağlantı kopup yeniden denenirse) çift kayıt oluşturmaz.
 */
function yukle_(p) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const klasor = dosyaKlasoru_(p.dosya);
    const isaret = 'id:' + p.id + '|';
    let enBuyuk = 0;
    const files = klasor.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      const m = /^(\d+)/.exec(f.getName());
      const n = m ? parseInt(m[1], 10) : 0;
      if ((f.getDescription() || '').indexOf(isaret) === 0) {
        return { ok: true, tekrar: true, sira: n };
      }
      if (n > enBuyuk) enBuyuk = n;
    }
    const sira = enBuyuk + 1;
    const aciklama = String(p.aciklama || '').trim();
    const sadeAciklama = temizAd_(aciklama).slice(0, 50);
    const ad = ('00' + sira).slice(-3) + (sadeAciklama ? '_' + sadeAciklama : '') +
      '.' + uzanti_(p.mime, p.ad);

    const blob = Utilities.newBlob(Utilities.base64Decode(p.veri), p.mime || 'image/jpeg', ad);
    const file = klasor.createFile(blob);
    file.setDescription(isaret + aciklama);

    tablo_().appendRow([
      Utilities.formatDate(new Date(), 'Europe/Istanbul', 'dd.MM.yyyy HH:mm'),
      temizAd_(p.dosya), sira, ad, aciklama, p.kisi || '', file.getUrl()
    ]);
    return { ok: true, sira: sira };
  } finally {
    lock.releaseLock();
  }
}
