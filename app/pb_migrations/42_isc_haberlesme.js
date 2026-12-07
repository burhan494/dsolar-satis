/// <reference path="../pb_data/types.d.ts" />
// Haberleşme kopukluğu düzeltmesi: düzeltilen günlerin ham iSolarCloud değeri ve eksik inverter payı (gün → {ham, pay, inv})
migrate((app) => {
  const c = app.findCollectionByNameOrId("ges_aylik");
  if (!c.fields.getByName("iscEk")) c.fields.add(new JSONField({ name: "iscEk", maxSize: 50000 }));
  app.save(c);
}, (app) => {});
