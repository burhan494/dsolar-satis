/// <reference path="../pb_data/types.d.ts" />
// Saatte bir iSolarCloud senkronu ve yöneticinin "Şimdi çek" düğmesi için uç nokta.
cronAdd("isc_senk", "17 * * * *", () => { try { require(`${__hooks}/isc_lib.js`).senk($app, false); } catch (e) { console.log("isc senk hatası", e); } });
routerAdd("POST", "/api/dsolar/isc-senk", (e) => {
  const a = e.auth;
  if (!a || !a.getBool("aktif") || (a.getString("rol") !== "yonetici" && a.getString("y_ges") !== "d")) return e.json(403, { mesaj: "GES düzenleme yetkisi gerekli" });
  return e.json(200, require(`${__hooks}/isc_lib.js`).senk($app, true));
}, $apis.requireAuth("users"));
// Bağlantı bilgilerini kaydet (gizli alanlar API'den yazılamadığı için sunucu tarafında yazılır)
routerAdd("POST", "/api/dsolar/isc-ayar", (e) => {
  const a = e.auth;
  if (!a || a.getString("rol") !== "yonetici" || !a.getBool("aktif")) return e.json(403, { mesaj: "Yalnız yönetici" });
  const b = e.requestInfo().body || {};
  let r; try { r = $app.findFirstRecordByFilter("isc_ayar", "anahtar = 'ana'"); } catch (x) { r = new Record($app.findCollectionByNameOrId("isc_ayar")); r.set("anahtar", "ana"); }
  ["appkey", "secret", "sifre"].forEach((k) => { if (b[k]) r.set(k, String(b[k]).trim()); });
  ["kullanici", "gw", "baslangic", "psId"].forEach((k) => { if (b[k] != null) r.set(k, String(b[k]).trim()); });
  if (b.appkey || b.secret || b.sifre || b.kullanici) { r.set("token", ""); r.set("tokenAt", 0); }
  $app.save(r);
  return e.json(200, { tamam: true });
}, $apis.requireAuth("users"));
// Sahadan durma sebebi: GES düzenleme yetkisi olan (yönetici ya da GES "d") inverter için sebep seçer/kapatır.
// Kayıt fin_ayarlar.ges_ayar.deger.hab altında tutulur, olay defterine de yazılır; ardından sınıflandırma ve düzeltme yeniden uygulanır.
routerAdd("POST", "/api/dsolar/ges-sebep", (e) => {
  const a = e.auth;
  if (!a || !a.getBool("aktif") || (a.getString("rol") !== "yonetici" && a.getString("y_ges") !== "d")) return e.json(403, { mesaj: "GES düzenleme yetkisi gerekli" });
  const L = require(`${__hooks}/isc_lib.js`), b = e.requestInfo().body || {}, k = String(b.inv || "").trim(), kim = a.getString("name") || a.getString("email");
  const tarihOk = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || ""));
  if (!k) return e.json(400, { mesaj: "İnverter seçilmedi" });
  let r; try { r = $app.findFirstRecordByFilter("fin_ayarlar", "anahtar = 'ges_ayar'"); } catch (x) { r = new Record($app.findCollectionByNameOrId("fin_ayarlar")); r.set("anahtar", "ges_ayar"); }
  let d = {}; try { d = JSON.parse(r.getString("deger") || "{}") || {}; } catch (x) { d = {}; }
  const H = L.habListe(d.hab || {}), liste = H[k] || [], bugun = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  let olayBaslik = "", olayTur = "Arıza", olayKapat = false;
  if (b.kapat) { const ac = liste.filter((m) => !m.bit).pop(); if (!ac) return e.json(400, { mesaj: "Açık sebep kaydı yok" }); ac.bit = tarihOk(b.bit) ? b.bit : bugun; ac.kapatan = kim; olayBaslik = (b.ad || k) + ": " + (L.SEBEP[ac.sebep] || ac.sebep) + " sona erdi"; olayKapat = ac.olay; }
  else {
    if (!L.SEBEP[b.sebep] || b.sebep === "durdu") return e.json(400, { mesaj: "Sebep geçersiz" });
    if (!tarihOk(b.bas)) return e.json(400, { mesaj: "Başlangıç tarihi geçersiz" });
    liste.forEach((m) => { if (!m.bit) m.bit = b.bas; }); /* yeni sebep öncekini kapatır */
    const m = { sebep: b.sebep, bas: b.bas, bit: tarihOk(b.bit) ? b.bit : null, not: String(b.not || "").slice(0, 500), kim: kim, t: new Date().toISOString(), ad: String(b.ad || "").slice(0, 80) };
    try { const oc = $app.findCollectionByNameOrId("ges_olaylar"), o = new Record(oc);
      o.set("tarih", b.bas + " 12:00:00.000Z"); o.set("tur", { sebeke: "Şebeke kesintisi", bakim: "Bakım", diger: "Diğer" }[b.sebep] || "Arıza");
      o.set("baslik", ((b.ad || k) + ": " + L.SEBEP[b.sebep]).slice(0, 200)); o.set("cihaz", String(b.ad || k).slice(0, 120)); o.set("aciklama", ("Sahadan bildirildi (" + kim + ")" + (m.not ? ": " + m.not : "")).slice(0, 3000));
      o.set("durum", m.bit ? "Kapandı" : "Açık"); if (m.bit) o.set("kapanis", m.bit + " 12:00:00.000Z"); o.set("sorumlu", kim.slice(0, 120)); $app.save(o); m.olay = o.id; } catch (x) { console.log("olay yazılamadı", x); }
    liste.push(m); }
  H[k] = liste; d.hab = H; r.set("deger", d); $app.save(r);
  if (olayKapat) { try { const o = $app.findRecordById("ges_olaylar", olayKapat); o.set("durum", "Kapandı"); o.set("kapanis", (tarihOk(b.bit) ? b.bit : bugun) + " 12:00:00.000Z"); $app.save(o); } catch (x) {} }
  let S = null; try { const rec = $app.findFirstRecordByFilter("isc_ayar", "anahtar = 'ana'"); S = L.habUygula($app, rec, {}); $app.save(rec); } catch (x) { console.log("sebep uygulanamadı", x); }
  return e.json(200, { tamam: true, duzeltilenGun: S ? Object.keys(S.pay).length : 0 });
}, $apis.requireAuth("users"));

// Elle inverter verisi (sahadan alınan Excel): { veri: { invKey: { "YYYYMMDD": kWh } } } — mevcut elle veriyle birleştirilir, sonra düzeltme yeniden uygulanır
routerAdd("POST", "/api/dsolar/isc-elle", (e) => {
  const a = e.auth;
  if (!a || !a.getBool("aktif") || (a.getString("rol") !== "yonetici" && a.getString("y_ges") !== "d")) return e.json(403, { mesaj: "GES düzenleme yetkisi gerekli" });
  const L = require(`${__hooks}/isc_lib.js`), b = e.requestInfo().body || {}, V = b.veri || {};
  let rec; try { rec = $app.findFirstRecordByFilter("isc_ayar", "anahtar = 'ana'"); } catch (x) { return e.json(400, { mesaj: "iSolarCloud kaydı yok" }); }
  const INV = JSON.parse(rec.getString("inv") || "{}") || {}; if (!INV.liste) return e.json(400, { mesaj: "İnverter listesi yok; önce iSolarCloud senkronu" });
  const keys = {}; INV.liste.forEach((x) => { keys[x.k] = 1; });
  let er; try { er = $app.findFirstRecordByFilter("fin_ayarlar", "anahtar = 'ges_elle'"); } catch (x) { er = new Record($app.findCollectionByNameOrId("fin_ayarlar")); er.set("anahtar", "ges_elle"); }
  let ev = {}; try { ev = JSON.parse(er.getString("deger") || "{}") || {}; } catch (x) { ev = {}; }
  const E = ev.veri || {}; let n = 0;
  Object.keys(V).forEach((k) => { if (!keys[k]) return; Object.keys(V[k] || {}).forEach((d) => { const v = +V[k][d]; if (!/^\d{8}$/.test(d) || !(v >= 0) || v > 100000) return; E[k] = E[k] || {}; E[k][d] = Math.round(v * 10) / 10; n++; }); });
  er.set("deger", { veri: E, kim: a.getString("name") || a.getString("email"), zaman: new Date().toISOString() }); $app.save(er);
  let S = null; try { S = L.habUygula($app, rec, {}); $app.save(rec); } catch (x) { console.log("elle veri uygulanamadı", x); }
  return e.json(200, { kayit: n, tamamlananGun: S && S.elleTop ? Object.keys(S.elleTop).length : 0 });
}, $apis.requireAuth("users"));
