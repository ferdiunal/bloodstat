// The Turkish text for each English one. test/language.test.ts sees to it that none is missing and none is left over.
// What stands in {…} is filled in later, so it has to be in both.
export const TR: Record<string, string> = {
  // The frame
  'Overview': 'Genel bakış', 'Live events': 'Canlı olaylar', 'Live': 'Canlı', 'Trends': 'Trendler', 'Funnels': 'Huniler', 'Retention': 'Geri dönüş', 'Replays': 'Kayıtlar',
  'People': 'Kişiler', 'Cohorts': 'Kohortlar', 'Flags': 'Bayraklar', 'Experiments': 'Deneyler', 'Surveys': 'Anketler', 'Errors': 'Hatalar', 'AI costs': 'Yapay zekâ maliyeti', 'SQL': 'SQL', 'Settings': 'Ayarlar',
  'Menu': 'Menü', '{n} here now': 'Şu an {n} kişi burada', 'Time': 'Zaman', 'Loading': 'Yükleniyor', 'Try again': 'Tekrar dene', "That didn't work": 'Bu olmadı',
  'Cancel': 'Vazgeç', 'Close': 'Kapat', 'Remove': 'Kaldır', 'Edit': 'Düzenle', 'Add': 'Ekle', 'Title': 'Başlık', 'Show': 'Göster', 'All': 'Tümü',
  'Nothing in this period': 'Bu dönemde bir şey yok', 'Nothing here': 'Burada bir şey yok', "This page isn't here": 'Böyle bir sayfa yok', 'To the overview': 'Genel bakışa dön',
  'New in Bloodstat': "Bloodstat'ta oluştur", 'Edit in Bloodstat': "Bloodstat'ta düzenle",

  // Signing in, and what Bloodstat answers
  'Address': 'Adres', 'Key': 'Anahtar', 'Sign in': 'Giriş yap', 'Language': 'Dil',
  'You can also paste the whole link that Bloodstat prints when it starts.': "Bloodstat'ın başlarken yazdığı bağlantının tamamını da yapıştırabilirsin.",
  'Bloodstat prints it when it starts, and it is on the page Set up.': "Bloodstat başlarken yazar. Bloodstat'taki “Set up” sayfasında da durur.",
  "Bloodstat doesn't answer. Is it running, and are you online?": "Bloodstat yanıt vermiyor. Çalışıyor mu, internet bağlantın var mı?",
  'There is something else than Bloodstat at {address}.': 'Bu adreste Bloodstat değil, başka bir şey var: {address}.', 'this address': 'bu adres', 'Bloodstat answered with {status}.': 'Bloodstat {status} yanıtını verdi.',
  'Your key has changed. Sign in again.': 'Anahtarın değişmiş. Yeniden giriş yap.', "This isn't Bloodstat.": 'Burası Bloodstat değil.', "That isn't the key.": 'Anahtar bu değil.',
  'Bloodstat is not at this address.': 'Bu adreste Bloodstat yok.', "I can't read that address. Write it as https://stats.yourcompany.com.": 'Bu adresi okuyamadım. Şöyle yaz: https://stats.yourcompany.com.',
  'The key is missing. It starts with key_.': 'Anahtar eksik. key_ ile başlar.',

  // Settings
  'Look': 'Görünüm', 'Like the device': 'Cihaz gibi', 'Light': 'Açık', 'Dark': 'Koyu', 'Colours': 'Renkler', 'Project': 'Proje', 'Tenant ID': 'Tenant kimliği', 'Tenants': 'Tenantlar', 'Main Bloodstat': 'Ana Bloodstat', '{name}, open another tenant': '{name}, başka bir tenant aç',
  'Open one to see its panel, or manage it': 'Panelini görmek istediğin tenantı aç ya da yönet', 'Open its panel': 'Panelini aç', 'Manage': 'Yönet', 'Actions': 'İşlemler', 'Token': 'Belirteç', 'New tenant': 'Yeni tenant', '{name} is there': '{name} oluşturuldu', 'Open the main Bloodstat': "Ana Bloodstat'ı aç", 'Open now': 'Şu an açık', 'Search tenants': 'Tenant ara', 'No tenants yet': 'Henüz tenant yok',
  'Make one here, or let your app do it with a POST to /v1/tenants.': 'Buradan oluştur ya da uygulaman /v1/tenants adresine POST atarak oluştursun.',
  'The one from your app, if it has one for this tenant. Leave it empty to get a new one.': 'Bu tenant uygulamanda da varsa oradaki kimliğini yaz. Boş bırakırsan yeni bir kimlik verilir.',
  'At most 64 letters, digits or . _ : @ -, without spaces': 'En fazla 64 İngilizce harf, rakam ya da . _ : @ -, boşluksuz', 'There is a tenant with this ID already': 'Bu kimlikle bir tenant zaten var',
  'Changed': 'Değişiklik', 'Save the name': 'Adı kaydet', 'The name is changed': 'Ad değişti', 'For its site': 'Sitesi için', 'This token can only send events, so everybody may see it': 'Bu belirteç yalnızca olay gönderebilir, herkesin görmesinde sakınca yok',
  'For its panel': 'Paneli için', 'Whoever has this key sees and changes everything of this tenant, and nothing of another': 'Bu anahtarı bilen, bu tenantın her şeyini görür ve değiştirir; başka tenantlara erişemez',
  'Show the key': 'Anahtarı göster', 'Copy the key': 'Anahtarı kopyala', 'The key is copied': 'Anahtar kopyalandı', 'Copy a login link': 'Giriş bağlantısını kopyala', 'The link is copied. The key is in it': 'Bağlantı kopyalandı. Anahtar içinde',
  'Delete the tenant': 'Tenantı sil', 'Its token and key stop working at once': 'Belirteci ve anahtarı hemen çalışmaz olur', 'Delete {name}?': '{name} silinsin mi?', '{name} is deleted': '{name} silindi', 'Delete it': 'Sil', 'Erase it for good': 'Kalıcı olarak sil',
  'Its site and its panel stop working at once. The data is put away on the server.': 'Sitesinden olay gelmez, paneli de hemen kapanır. Verisi sunucuda kenara kaldırılır.',
  'Its site and its panel stop working at once. The data is erased, and nobody can bring it back.': 'Sitesinden olay gelmez, paneli de hemen kapanır. Verisi silinir ve kimse geri getiremez.',
  'Erase the data too': 'Verisini de sil', 'Type {name} to go on': 'Devam etmek için {name} yaz', 'Another tenant is open now': 'Şu an başka bir tenant açık',
  'Somebody opened it in another tab of this browser. This page is still about {name}.': 'Bu tarayıcının başka bir sekmesinde açıldı. Bu sayfa hâlâ {name} için.', 'Go to the other one': 'Diğerine geç', 'Stay with this one': 'Bunda kal',
  'Time zone': 'Saat dilimi', 'Token for your site': 'Siten için belirteç',
  'The token is copied': 'Belirteç kopyalandı', 'Copy the token': 'Belirteci kopyala', 'Sign out': 'Çıkış yap', 'Sign out?': 'Çıkış yapılsın mı?', 'You need the key to come back.': 'Geri dönmek için anahtar gerekir.',
  'More in Bloodstat': "Bloodstat'ta dahası", 'Set up': 'Kurulum', 'The code for your site, and the keys': 'Siten için kod ve anahtarlar', 'Heatmaps': 'Isı haritaları', 'Where people click and how far they scroll': 'Nereye tıklanıyor, ne kadar aşağı iniliyor',
  "Bloodstat's own pages": "Bloodstat'ın kendi sayfaları", 'With forms to make cohorts, experiments and surveys': 'Kohort, deney ve anket oluşturma formları burada',

  // Time
  'Last 24 hours': 'Son 24 saat', '24h': '24 sa', 'Last 7 days': 'Son 7 gün', '7d': '7 gün', 'Last 30 days': 'Son 30 gün', '30d': '30 gün', 'Last 90 days': 'Son 90 gün', '90d': '90 gün', 'All time': 'Tüm zamanlar',
  '{s} s': '{s} sn', '{m} m {s} s': '{m} dk {s} sn', '{m} m': '{m} dk', '{h} h {m} m': '{h} sa {m} dk', '{d} d': '{d} gün',
  'now': 'şimdi', '{n} s ago': '{n} sn önce', '{n} min ago': '{n} dk önce', '{n} h ago': '{n} sa önce', '{n} d ago': '{n} gün önce',
  '{day}, {from} to {to}': '{day}, {from}–{to}', 'Week of {day}': '{day} haftası', 'Month of {day}': '{day} ile başlayan ay', 'so far': 'şu ana kadar',
  'Mon': 'Pzt', 'Tue': 'Sal', 'Wed': 'Çar', 'Thu': 'Per', 'Fri': 'Cum', 'Sat': 'Cmt', 'Sun': 'Paz',
  'Monday': 'Pazartesi', 'Tuesday': 'Salı', 'Wednesday': 'Çarşamba', 'Thursday': 'Perşembe', 'Friday': 'Cuma', 'Saturday': 'Cumartesi', 'Sunday': 'Pazar',
  '30 minutes': '30 dakika', '1 hour': '1 saat', '1 day': '1 gün', '7 days': '7 gün', '14 days': '14 gün', '30 days': '30 gün',

  // Filters
  'Filter': 'Filtrele', 'Where': 'Koşul', 'and': 've', 'or': 'veya', 'How the filters go together': 'Filtreler nasıl birleşsin', 'What to filter by': 'Neye göre filtrelensin', 'How to compare': 'Nasıl karşılaştırılsın',
  'Value for {field}': '{field} için değer', 'Text': 'Metin', "This isn't a number": 'Bu bir sayı değil', 'Choose a day': 'Gün seç', 'Yes': 'Evet', 'No': 'Hayır', 'Days': 'Günler', 'days': 'gün', 'From': 'En az', 'To': 'En çok',
  'Add a filter': 'Filtre ekle', 'Remove this filter': 'Bu filtreyi kaldır', 'Remove all': 'Tümünü kaldır', 'Remove all filters': 'Tüm filtreleri kaldır', 'No filters yet. Everything is shown.': 'Henüz filtre yok. Her şey gösteriliyor.',
  "This page can't filter by {fields}. It leaves that out.": 'Bu sayfa şuna göre filtreleyemez, o yüzden dışarıda bıraktı: {fields}.',
  'is one of': 'şunlardan biri', 'is none of': 'şunların dışında', 'is': 'eşittir', "isn't": 'eşit değildir', 'contains': 'içerir', "doesn't contain": 'içermez', 'is less than': 'şundan küçük', 'is at most': 'en fazla',
  'is more than': 'şundan büyük', 'is at least': 'en az', 'is between': 'şunların arasında', 'in the last … days': 'son … gün içinde', 'is empty': 'boş', "isn't empty": 'dolu',
  'is on': 'şu gün', "isn't on": 'şu gün değil', 'is before': 'şundan önce', 'is until': 'en geç', 'is after': 'şundan sonra', 'is since': 'şundan beri',
  'matches': 'şu kalıba uyar', "doesn't match": 'şu kalıba uymaz', 'is set': 'dolu', "isn't set": 'boş',
  '{field} {how} {value}': '{field} {how}: {value}', '{field} in the last {n} days': '{field}: son {n} gün', '{field} between {a} and {b}': '{field}: {a} – {b}', '{names} and {n} more': '{names} ve {n} tane daha',
  'Choose': 'Seç', 'Search or type': 'Ara ya da yaz', 'Search': 'Ara', 'Use “{text}”': '“{text}” değerini kullan', 'No matches': 'Eşleşen yok', 'Clear': 'Temizle',
  'Often used': 'Sık kullanılanlar', 'Properties of events': 'Olay özellikleri', 'Properties of people': 'Kişi özellikleri',

  // Tables
  'Sort': 'Sırala', 'Columns': 'Sütunlar', 'Ascending': 'Artan', 'Descending': 'Azalan', 'What to sort by': 'Neye göre sıralansın', 'Which way': 'Hangi yönde', 'Remove this order': 'Bu sıralamayı kaldır', 'The usual order': 'Varsayılan sıra',
  'The usual order. Add a column to sort by, and another one for rows that are the same there.': 'Varsayılan sıra geçerli. Sıralamak için bir sütun ekle; orada eşit olan satırlar için bir tane daha ekleyebilirsin.',
  'Add a column': 'Sütun ekle', 'Add a property': 'Özellik ekle', 'The usual columns': 'Varsayılan sütunlar', '{column}, descending': '{column}, azalan', '{column}, ascending': '{column}, artan', 'Sort by {column}': 'Şuna göre sırala: {column}',
  'Clear the search': 'Aramayı temizle', 'Nothing fits': 'Uyan bir şey yok', 'Nobody fits': 'Uyan kimse yok', '{from} to {to} of {total}': '{total} satırdan {from}–{to} arası', '{n} on a page': 'Sayfada {n}', 'Rows on a page': 'Sayfadaki satır sayısı',
  'Name': 'Ad', 'Kind': 'Tür', 'Status': 'Durum', 'Stage': 'Durum', 'Made': 'Oluşturma', 'Started': 'Başlangıç', 'Ended': 'Bitiş', '{n} person': '{n} kişi', '{n} people': '{n} kişi', '{n} event': '{n} olay', '{n} events': '{n} olay',

  // Charts
  'Visitors': 'Ziyaretçi', 'Page views': 'Sayfa görüntüleme', 'Visits': 'Ziyaret', 'Events': 'Olaylar', 'The time before': 'Önceki dönem', '{number} over time': '{number}, zamana göre', '{share} more than before': 'Öncekinden {share} fazla', '{share} less than before': 'Öncekinden {share} az',
  'Per visit': 'Ziyaret başına', 'Left at once': 'Hemen çıkan', 'Hours of the week': 'Haftanın saatleri', 'Visitors, in {zone}': 'Ziyaretçi sayısı, saat dilimi {zone}', 'visitors': 'ziyaretçi', '{unit} by hour and day of the week': 'Saate ve haftanın gününe göre {unit}', 'Less': 'Az', 'More': 'Çok',
  'Pages': 'Sayfalar', 'Sources': 'Kaynaklar', 'Devices': 'Cihazlar', 'Browsers': 'Tarayıcılar', 'Systems': 'Sistemler', 'Time zones': 'Saat dilimleri', 'Direct': 'Doğrudan', 'Computer': 'Bilgisayar', 'Phone': 'Telefon', 'Tablet': 'Tablet',
  '(none)': '(yok)', 'none': 'yok', '(no name)': '(adsız)', 'Others': 'Diğerleri', 'Trend': 'Trend', 'No rows': 'Satır yok', 'No times to draw': 'Çizilecek zaman yok', 'A line needs a time in the first column and numbers in the others.': 'Çizgi için ilk sütunda zaman, diğerlerinde sayı olmalı.',
  'Remove “{chart}”?': '“{chart}” kaldırılsın mı?', "It goes from Bloodstat's own overview too. The events stay.": "Bloodstat'ın kendi genel bakışından da kalkar. Olaylar yerinde kalır.",
  'Add to overview': 'Genel bakışa ekle', 'It is on the overview now': 'Artık genel bakışta',

  // Events
  'What and where': 'Ne ve nerede', 'Times are in {zone}': 'Saatler {zone} diliminde', 'here now': 'şu an burada', 'events in an hour': 'olay, son bir saatte', 'Events each minute': 'Dakika başına olay', 'events': 'olay',
  'No events in this period': 'Bu dönemde olay yok', 'They show up here as soon as they come in.': 'Geldikleri anda burada görünürler.', 'Visitor {id}': 'Ziyaretçi {id}', 'About this person': 'Bu kişi hakkında', '{time}, by {person}': '{time}, {person}',
  'Page view': 'Sayfa görüntüleme', 'Left the page': 'Sayfadan çıkış', 'Clicks and fields': 'Tıklama ve form', 'Signed in': 'Giriş yaptı', 'Page speed': 'Sayfa hızı', 'Rage click': 'Sinirli tıklama', 'Dead click': 'Boşa tıklama',
  'Person changed': 'Kişi değişti', 'Screen': 'Ekran', 'Alias': 'Takma ad', 'Group changed': 'Grup değişti', 'Asked for a flag': 'Bayrak soruldu', 'AI answer': 'Yapay zekâ yanıtı', 'AI embedding': 'Yapay zekâ gömmesi', 'AI conversation': 'Yapay zekâ sohbeti', 'AI step': 'Yapay zekâ adımı',
  'Survey shown': 'Anket gösterildi', 'Survey answered': 'Anket yanıtlandı', 'Survey closed': 'Anket kapatıldı',
  'Event': 'Olay adı', 'ID of the person': 'Kişi kimliği', 'Page': 'Sayfa', 'Host': 'Alan adı', 'Title of the page': 'Sayfa başlığı', 'Source': 'Kaynak', 'Page before': 'Önceki sayfa', 'Campaign': 'Kampanya kaynağı', 'Medium of the campaign': 'Kampanya aracı', 'Name of the campaign': 'Kampanya adı',
  'Browser': 'Tarayıcı', 'Version of the browser': 'Tarayıcı sürümü', 'System': 'Sistem', 'Version of the system': 'Sistem sürümü', 'Device': 'Cihaz', 'Width of the screen': 'Ekran genişliği', 'Height of the screen': 'Ekran yüksekliği', 'Width of the window': 'Pencere genişliği', 'Height of the window': 'Pencere yüksekliği',
  'Visit': 'Ziyaret kimliği', 'First page of the visit': 'Ziyaretin ilk sayfası', 'Source of the visit': 'Ziyaretin kaynağı', 'Text that was clicked': 'Tıklanan metin', 'Library': 'Kitaplık', 'Version of the library': 'Kitaplık sürümü', 'Is signed in': 'Giriş yapmış',
  'Answer of the flag': 'Bayrağın yanıtı', 'Message of the error': 'Hata iletisi', 'LCP in ms': 'LCP, ms', 'FCP in ms': 'FCP, ms', 'CLS': 'CLS', 'INP in ms': 'INP, ms', 'AI model': 'Yapay zekâ modeli', 'AI provider': 'Yapay zekâ sağlayıcısı', 'AI cost in $': 'Yapay zekâ maliyeti, $', 'AI wait in s': 'Yapay zekâ beklemesi, sn',
  'Email': 'E-posta', 'First source': 'İlk kaynak', 'First page': 'İlk sayfa', 'First seen': 'İlk görülme', 'Last seen': 'Son görülme',

  // Trends, funnels and retention
  'How often things happen, next to each other': 'Olaylar ne sıklıkta oluyor, yan yana', 'Add an event': 'Olay ekle', 'Count': 'Ne sayılsın', 'Times': 'Kez', 'Each point is': 'Her nokta', 'Hours': 'Saat', 'Weeks': 'Haftalar', 'Months': 'Aylar', 'Split by': 'Şuna göre böl', 'In total': 'Toplam',
  'The sum of all points. Somebody who came on two days counts twice.': 'Tüm noktaların toplamı. İki gün gelen biri iki kez sayılır.',
  'How many people go from one step to the next, and where they stop': 'Kaç kişi bir adımdan diğerine geçiyor, nerede bırakıyor', 'Funnel': 'Huni', 'Steps': 'Adımlar', 'Step {n}': '{n}. adım', 'Remove step {n}': '{n}. adımı kaldır', 'Next step': 'Sonraki adım', 'All steps within': 'Tüm adımlar şu sürede',
  'From {first} to {last}': '{first} → {last}', 'A funnel needs two steps': 'Huni için iki adım gerekir', 'Choose what people do first, and what you want them to do after that.': 'Önce ne yaptıklarını, sonra ne yapmalarını istediğini seç.',
  '{share} came this far': '{share} buraya kadar geldi', '{share} went on, usually within {time}.': '{share} devam etti, genelde {time} içinde.', '{share} went on.': '{share} devam etti.', '{n} stopped here.': '{n} kişi burada bıraktı.',
  'Who comes back, and how long after the first time': 'Kimler geri geliyor ve ilk seferden ne kadar sonra', 'Count in': 'Sayma birimi', 'Did this for the first time': 'Bunu ilk kez yapan', 'And came back to do this': 'Ve bunu yapmak için geri gelen', 'Came back': 'Geri gelenler',
  'Paler cells are periods that are still going on.': 'Soluk hücreler henüz bitmemiş dönemlerdir.', 'Who comes back: {event}': 'Kimler geri geliyor: {event}', 'Month of': 'Ay', 'Week of': 'Hafta', 'Day': 'Gün', 'First': 'İlk',

  // People and replays
  'Everybody who visited, the latest first': 'Gelen herkes, en son gelen en üstte', 'Name, email or ID': 'Ad, e-posta ya da kimlik', 'Nobody yet': 'Henüz kimse yok', 'Person': 'Kişi', 'visits': 'ziyaret', 'page views': 'sayfa görüntüleme', 'What is known': 'Bilinenler', 'IDs': 'Kimlikler',
  'Last seen: {when}': 'Son görülme: {when}', 'Visit, {time}': 'Ziyaret, {time}', 'Without a visit, {time}': 'Ziyaret dışı, {time}', 'Watch': 'İzle', 'These are the newest {n} events.': 'Bunlar en yeni {n} olay.',
  "Visits as people saw them. They play in Bloodstat's own player.": "Ziyaretler, kişinin gördüğü haliyle. Bloodstat'ın kendi oynatıcısında açılır.", 'Began': 'Başladı', 'Length in s': 'Süre, sn', 'Clicks': 'Tıklama', 'Keys': 'Tuş', 'Going on now': 'Şu an sürüyor',
  'Person or page': 'Kişi ya da sayfa', 'No replays yet': 'Henüz kayıt yok', "PostHog's library records visits when session_recording isn't switched off where you start it.": 'PostHog kitaplığı, başlattığın yerde session_recording kapatılmadıysa ziyaretleri kaydeder.',
  'These are the newest {n}. Filters only look among them.': 'Bunlar en yeni {n} kayıt. Filtreler yalnızca bunların içinde arar.',
  'Cohort': 'Kohort', 'Groups of people who have something in common': 'Ortak bir yanı olan kişi grupları', 'A fixed list of people': 'Sabit bir kişi listesi', 'Changes with what people do': 'Kişilerin yaptıklarına göre değişir', 'What it is': 'Ne olduğu', 'Changes': 'Değişen', 'Fixed': 'Sabit',
  'Search cohorts': 'Kohortlarda ara', 'No cohorts yet': 'Henüz kohort yok', 'Flags, funnels and questions in SQL can be about a cohort.': "Bayraklar, huniler ve SQL soruları bir kohort hakkında olabilir.",

  // Flags
  'Turn parts of your app on and off without a release': 'Uygulamanın parçalarını yeni sürüm çıkarmadan aç ya da kapat', 'Flag': 'Bayrak', 'New flag': 'Yeni bayrak', '{flag} is there': '{flag} oluşturuldu', 'Key, the name in your code': 'Anahtar, yani kodundaki adı', 'Letters, digits, - and _ only': 'Yalnızca harf, rakam, - ve _',
  'What it does': 'Ne yapar', 'Who gets it': 'Kimler alır', '{share} of people': 'Kişilerin {share} kadarı', 'Some people': 'Bazı kişiler', '{share} of some people': 'Bazı kişilerin {share} kadarı', 'Make it': 'Oluştur', 'Part in %': 'Pay, %', 'Variants': 'Varyantlar', 'Made for': 'Ne için', 'Itself': 'Kendisi', 'An experiment': 'Bir deney', 'A survey': 'Bir anket',
  'On': 'Açık', 'Off': 'Kapalı', '{flag} is on': '{flag} açık', '{flag} is off': '{flag} kapalı', 'Search flags': 'Bayraklarda ara', 'No flags yet': 'Henüz bayrak yok', 'Your app asks for a flag by its key, and you decide here who gets it.': 'Uygulaman bayrağı anahtarıyla sorar, kimlerin alacağına burada sen karar verirsin.',
  'People where {conditions}': 'Şu koşullara uyanlar: {conditions}', 'Everybody': 'Herkes', 'Nobody': 'Hiç kimse', 'They get {variant}.': 'Alacakları varyant: {variant}.', 'Part that gets it': 'Alanların payı', '{share} get {flag} now': '{flag} artık {share} oranında veriliyor', '{n} groups of people': '{n} kişi grubu',
  'not in cohort {id}': '{id} numaralı kohortta değil', 'in cohort {id}': '{id} numaralı kohortta', 'Somebody gets it if they fit into one of these groups.': 'Bu gruplardan birine uyan herkes alır.', 'This flag has no group of people.': 'Bu bayrağın bir kişi grubu yok.',
  'An experiment uses this flag. A change here changes who takes part.': 'Bu bayrağı bir deney kullanıyor. Buradaki değişiklik, deneye kimlerin katıldığını değiştirir.', 'What people got': 'Kişiler ne aldı', 'In the last 30 days': 'Son 30 günde', 'Nobody asked for it': 'Kimse sormadı', 'In your code': 'Kodunda',

  // Experiments
  'Which of two ways works better': 'İki yoldan hangisi daha iyi çalışıyor', 'Experiment': 'Deney', 'Search experiments': 'Deneylerde ara', 'No experiments yet': 'Henüz deney yok', 'Half of the people see the new way, and you see what they do more often.': 'Kişilerin yarısı yeni yolu görür, sen de hangisinin daha çok işe yaradığını görürsün.',
  'Not started': 'Başlamadı', 'Running': 'Sürüyor', 'Paused': 'Duraklatıldı', 'No new people': 'Yeni kişi almıyor', 'Stopped': 'Durdu', 'Start': 'Başlat', 'Pause': 'Duraklat', 'Go on': 'Devam et', 'Stop': 'Durdur', 'It has stopped': 'Durduruldu',
  '{n} day': '{n} gün', '{n} days': '{n} gün', '{n} day so far': '{n} gündür', '{n} days so far': '{n} gündür', 'Stop this experiment?': 'Deney durdurulsun mu?', 'The results stay as they are, and nobody new takes part.': 'Sonuçlar olduğu gibi kalır, yeni kimse katılmaz.',
  'Between {low} and {high}': '{low} ile {high} arasında', 'nobody yet': 'henüz kimse yok', '{share} sure it is between {low} and {high}': '{share} güvenle {low} ile {high} arasında', 'Better': 'Daha iyi', 'Worse': 'Daha kötü', '{share} chance that it is better': '{share} olasılıkla daha iyi',
  'Not enough people yet to say anything.': 'Bir şey söylemek için henüz yeterli kişi yok.', 'Goal {n}': '{n}. hedef', 'Part of the people who did it': 'Bunu yapanların payı', 'For each person': 'Kişi başına', "{n} people saw more than one variant. They don't count.": '{n} kişi birden fazla varyant gördü. Onlar sayılmıyor.',
  "It hasn't started": 'Henüz başlamadı', 'Put the flag in your app, and press Start. From then on people get one of the variants, and always the same one.': 'Bayrağı uygulamana koy ve Başlat’a bas. O andan sonra herkes varyantlardan birini, hep aynısını görür.', 'It has no goal': 'Hedefi yok',
  'Give everybody one variant': 'Herkese tek varyant ver', 'This ends the experiment.': 'Bu, deneyi bitirir.', 'Give everybody {variant}?': 'Herkese {variant} verilsin mi?', 'Give everybody {variant}': 'Herkese {variant} ver', 'Everybody gets {variant} now': 'Artık herkes {variant} alıyor',
  'The flag {flag} answers {variant} for everybody from then on.': 'O andan sonra {flag} bayrağı herkese {variant} yanıtını verir.',

  // Surveys
  'Ask the people who are on your site': 'Sitendeki kişilere sor', 'Survey': 'Anket', 'Questions': 'Sorular', 'Search surveys': 'Anketlerde ara', 'No surveys yet': 'Henüz anket yok', 'A survey is a few questions in a corner of your site.': 'Anket, sitenin bir köşesinde çıkan birkaç sorudur.',
  '{n} answers': '{n} yanıt', '{n} answers, {average} on average': '{n} yanıt, ortalama {average}', 'No answers yet': 'Henüz yanıt yok', 'People see it now': 'Artık görünüyor', 'Stop this survey?': 'Anket durdurulsun mu?', 'Nobody sees it from then on. The answers stay.': 'O andan sonra kimse görmez. Yanıtlar kalır.',
  'people saw it': 'kişi gördü', 'answered': 'yanıtladı', 'closed it': 'kapattı', 'of the times it was shown': 'gösterildiği seferler içinde', 'Newest answers': 'En yeni yanıtlar',

  // Errors
  "What went wrong in people's browsers and on your servers": 'Tarayıcılarda ve sunucularında neler ters gitti', 'Error': 'Hata', 'Kind of error': 'Hata türü', 'File': 'Dosya', 'Message or kind of error': 'Hata iletisi ya da türü', 'No open errors': 'Açık hata yok', 'None here': 'Burada yok',
  'The last {n} days': 'Son {n} gün', '{n} time': '{n} kez', '{n} times': '{n} kez', '{error} in {file}': '{error}, {file}', 'Open': 'Açık', 'Solved': 'Çözüldü', 'Ignored': 'Yok sayıldı',
  'Mark as solved': 'Çözüldü olarak işaretle', 'Solved. It opens again if it comes back.': 'Çözüldü. Tekrar olursa yeniden açılır.', 'Ignore': 'Yok say', 'You no longer see it among the open ones': 'Artık açık olanlar arasında görünmez', 'Open again': 'Yeniden aç', 'It is open again': 'Yeniden açıldı',
  'times': 'kez', 'people': 'kişi', 'first': 'ilk', 'last': 'son', 'How often it happened': 'Ne sıklıkta oldu', 'Where it happened': 'Nerede oldu', 'From the newest one. The line that failed comes first.': 'En yenisinden. Hata veren satır en üstte.', 'It came without a stack trace': 'Çağrı izi olmadan geldi', 'Newest': 'En yeniler',

  // AI
  "What your app's calls to AI models cost": 'Uygulamanın yapay zekâ çağrıları ne kadar tutuyor', 'Spent': 'Harcama', 'spent': 'harcandı', 'calls': 'çağrı', 'tokens in': 'giren token', 'tokens out': 'çıkan token', 'usual wait': 'olağan bekleme', 'failed': 'başarısız',
  '{n} calls came without a price, so they count as $0.': '{n} çağrı fiyatsız geldi, bu yüzden 0 $ sayılıyor.', 'Cost over time': 'Zamana göre maliyet', 'Models': 'Modeller', 'Newest calls': 'En yeni çağrılar', 'When': 'Zaman', 'Model': 'Model', 'Tokens in': 'Giren token', 'Tokens out': 'Çıkan token', 'Wait': 'Bekleme', 'Cost': 'Maliyet', 'Failed': 'Başarısız',
  'No calls in this period': 'Bu dönemde çağrı yok', 'No calls yet': 'Henüz çağrı yok',
  "Let PostHog's library wrap the client that you use. There is one for Anthropic, Gemini, LangChain and the Vercel AI SDK too, and for Python.": 'Kullandığın istemciyi PostHog kitaplığıyla sar. Anthropic, Gemini, LangChain, Vercel AI SDK ve Python için de var.',

  // SQL
  'Ask anything about your events, in the same SQL as in PostHog': "Olayların hakkında her şeyi sor, PostHog'daki SQL ile aynı", 'Question in SQL': 'SQL sorusu', 'Run': 'Çalıştır', 'or Ctrl + Enter': 'ya da Ctrl + Enter', 'Examples': 'Örnekler', 'Answer': 'Yanıt', 'A question': 'Bir soru', 'Show as': 'Gösterim',
  'Visitors each day': 'Günlük ziyaretçi', 'Events by name': 'Ada göre olaylar', 'Slowest pages': 'En yavaş sayfalar', 'Newest events': 'En yeni olaylar', 'Table': 'Tablo', 'Line': 'Çizgi', 'Bars': 'Çubuk', 'Number': 'Sayı',
  '{n} rows from {events} events in {ms} ms': '{events} olaydan {n} satır, {ms} ms', '{n} or more rows from {events} events in {ms} ms': '{events} olaydan {n} ya da daha çok satır, {ms} ms',
};
