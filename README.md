# Kura

Yarınki yazılımcı gecesinin çekiliş sahnesi. Katılımcılar hazır Google Formu doldurur. İsimler ve öğrenci numaraları buraya alınır, sahnede çekilir.

Bilet **öğrenci numarasına** göredir, isme değil. Aynı numara tek kişidir. Bir oturumda çıkan numara o oturumda tekrar gelmez. Salondakiler bunu görmez: çarkta isimler durur, sahnede “bir daha çıkmaz” yazmaz. **Sonraki oturum** deyince herkes yeniden aday olur.

## Yarın

Altı oturum, her oturumda on çekiliş varsayımı:

1. `npm install` ve `npm run dev`.
2. Etkinlik adını yaz. **10 çekiliş aç**. İstersen adlarını değiştir.
3. Listeyi getir. Formda **öğrenci numarası** alanı olmalı.
   - Google Form → Yanıtlar → üç nokta → **Yanıtları indir (.csv)**, sonra **CSV yükle**. Dosyayı sayfaya sürüklemek de olur.
   - Form bir E-Tabloya bağlıysa adres çubuğundaki bağlantıyı yapıştır. Tablonun paylaşımı “bağlantıya sahip olan herkes görüntüleyici” olmalı. **Şimdi al** listeyi çeker; açıkken yeni yanıtlar kendiliğinden eklenir.
4. Projeksiyonda **Sahne**. Boşluk tuşu çeker.
5. Kişi salondaysa **Kazanan burada**. Değilse **Salonda değil**: bu ödülü geçer, bir sonrakine bakılır.
6. Oturum bitince **Sonraki oturum**. Liste kalır, o oturumun kazananları kayıttadır, yeni oturumda numaralar yeniden çekilebilir.
7. Gün bitince **Kazananları indir**. CSV’de oturum ve öğrenci numarası da vardır.

Formu iki kez dolduran aynı numaraysa tek bilet olur. İki kişi aynı adı paylaşıyorsa numaraları ayırır.

Provayı **Prova listesi** ile yap. Gerçek CSV gelince prova isimleri ve prova kazananları kalkar. Yalnızca bu oturumun kazananlarını silmek için **Bu oturumu sıfırla**.

Kayıt QR’ı formda kalsın. Form bağlantısını yapıştırırsan, henüz isim yokken sahnede de bir QR görünür.

Liste, ödüller ve kazananlar bu tarayıcıda durur. Başka bir bilgisayara kendiliğinden geçmez. Çekilişi projeksiyonun bağlı olduğu makineden yönet.

## Geliştirme

```bash
npm install
npm run dev
npm test
```

Geliştirme sunucusu `http://127.0.0.1:3457` adresindedir.

## GitHub Pages (`bora399.github.io/kura`)

GitHub Pages sunucu çalıştırmaz. Bu yüzden E-Tablo canlı çekilmez; yarın isimleri **CSV yükle** ile al. Çekiliş, oturum kuralı ve sahne aynı kalır.

Anasayfada Vios Festival duruyor. Çekiliş `https://bora399.github.io/kura/` altına gider, o site silinmez.

```bash
npm install
npm run build:pages
```

`out/` içeriğini `bora399/bora399.github.io` deposunun `gh-pages` dalındaki `kura/` klasörüne kopyala:

```bash
git clone https://github.com/bora399/bora399.github.io.git
cd bora399.github.io
git checkout gh-pages
rm -rf kura
mkdir kura
cp -R /yol/kura/out/. kura/
git add kura
git commit -m "Add Kura raffle"
git push
```

GitHub → repo → Settings → Pages kaynağı `gh-pages` dalı, kök klasör `/` olsun. Birkaç dakika sonra adres: `https://bora399.github.io/kura/`
