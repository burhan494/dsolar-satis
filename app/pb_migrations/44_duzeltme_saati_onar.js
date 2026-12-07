/// <reference path="../pb_data/types.d.ts" />
// Bakiye düzeltme hesabın "updated" saatini yenilemiyordu; düzeltme günü, düzeltmeden önce girilmiş hareketler bakiyeye
// ikinci kez ekleniyordu. Son düzeltmesi hesabın güncelleme saatinden yeni olan hesaplarda saat, son düzeltmenin saatine çekilir.
migrate((app) => {
  let H = []; try { H = app.findAllRecords("fin_hesaplar"); } catch (e) { return; }
  H.forEach((h) => {
    let D = []; try { D = app.findRecordsByFilter("fin_duzeltmeler", "hesap = {:h}", "-created", 1, 0, { h: h.id }); } catch (e) { return; }
    if (!D.length) return; const dc = D[0].getString("created"), hu = h.getString("updated");
    if (dc && dc > hu && Math.abs(h.getFloat("acilis") - D[0].getFloat("yeni")) < 0.01) { app.db().newQuery("UPDATE fin_hesaplar SET updated = {:u} WHERE id = {:id}").bind({ u: dc, id: h.id }).execute(); console.log("düzeltme saati onarıldı:", h.getString("ad"), hu, "→", dc); }
  });
}, (app) => {});
