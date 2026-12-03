# Kura

TRETEK çekiliş sahnesi. Altı oturum, her oturumda on çekiliş. Her oturum kendi CSV listesini taşır. Bilet **öğrenci numarasına** göredir. Varsayılan olarak bir kez çıkan numara bir daha çekilmez; ismi çarkta durur. **Kazananlar tekrar çıksın** açıksa çıkan numara sonraki çekilişlerde de seçilebilir.

## Yarın

1. `npm install` ve `npm run dev`.
2. Altı CSV’yi yükle. Dosya adındaki numara slota gider:
   - `TRETEK 1. OTURUM KATILIM.csv`
   - `TRETEK 2. OTURUM DANONE.csv`
   - sonraki oturumlar aynı kalıpta
3. Birden fazla dosyayı birlikte seçebilir veya sayfaya bırakabilirsin. Yanlış slota düşerse oturum kutusuna tıklayıp o oturumdayken yeniden yükle.
4. Her oturumda on çekiliş vardır. İstersen adlarını değiştir.
5. Projeksiyonda **Sahne**. Boşluk tuşu çeker. Kişi salondaysa **Kazanan burada**. Değilse **Salonda değil**.
6. Oturum bitince **Sonraki oturum** veya kutulardan birine tıkla. Yeni listenin CSV’si o slota gider. **Kazananlar tekrar çıksın** kapalıysa önceki kazananlar çarkta görünür, sistem onları seçmez.
7. Gün bitince **Kazananları indir**. CSV’de oturum ve öğrenci numarası da vardır.

Aynı numarayı iki kez yazan kişi tek bilettir. İki kişi aynı adı paylaşıyorsa numaraları ayırır.

Provayı **Prova listesi** ile yap. Gerçek CSV gelince prova isimleri kalkar. Yalnızca bu oturumun kazananlarını silmek için **Bu oturumu sıfırla**.

Liste, ödüller ve kazananlar bu tarayıcıda durur. Çekilişi projeksiyonun bağlı olduğu makineden yönet. Form yanıtı CSV’sini depoya koyma.

## Geliştirme

```bash
npm install
npm run dev
npm test
```

Geliştirme sunucusu `http://127.0.0.1:3457` adresindedir.

## GitHub Pages (`bora399.github.io/kura`)

GitHub Pages sunucu çalıştırmaz. E-Tablo canlı çekilmez; isimleri **CSV yükle** ile al.

```bash
npm install
npm run build:pages
```

`out/` içeriğini `bora399/bora399.github.io` deposunun `gh-pages` dalındaki `kura/` klasörüne kopyala.
