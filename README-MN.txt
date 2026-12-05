SHOOG · хувилбар 32
Эх код: 68e205af4bc1088c5aec16e780c8ca809c4bd34f

source/ — Хувийн ChatGPT Sites-д ажиллаж буй хувилбарын эх код.
Node.js 24 дээр: cd source && node scripts/build.mjs && node scripts/test.mjs
Build нь Cloudflare Worker үүсгэнэ. Vercel Function биш.
Worker нь Sites-ийн нэвтрэлт, Cloudflare D1 (DB), R2 (BUCKET) ашигладаг.
Гадна хост дээр админ нэвтрэлтийг шинэчлээгүй байхад ажиллуулахгүй.
Энэ архивт D1/R2 өгөгдөл, байршуулсан PDF, нэвтрэх түлхүүр ороогүй.

vercel-preview/ — Зөвхөн туршилтын статик хувилбар.
Vercel дээр зөвхөн энэ хавтсыг deploy хийнэ: cd vercel-preview && npx vercel deploy
Нүүр хуудас, номын сангийн загвар ба эх код дахь нээлттэй холбоосууд орсон.
Байршуулсан ном, 40 МБ PDF нэмэх/солих, /libadmin ажиллахгүй.
Бүрэн номын санг сэргээж баталгаажуулахаас өмнө үндсэн домэйноо энэ хувилбар руу бүү шилжүүл.
