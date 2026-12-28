# Jingle Souls — Proje Analizi ve Yapay Zeka Devir Raporu (AI Handoff Report)

> **Rapor Tarihi:** 28 Aralık 2026  
> **Kaynak Kapsamı:** `/Users/alperbaris/Desktop/CODE/GameJam` kod tabanının tamamı (`35.567` satır, `32` kaynak dosya), önceki **35 Antigravity konuşması**, `/Users/alperbaris/Desktop/CODE/DEVLOG/GameJam/` altındaki **33 oturum günlüğü** ve `ege ile oyun` ön hazırlık sohbeti analiz edilerek doğrulandı.  
> **Amaç:** Bu belgeyi okuyan başka bir yapay zeka modelinin projeyi sıfırdan tahmin yürütmeden, tüm teknik ayrıntıları, evrimsel bağlamı, kullanıcı tercihlerini, tuzakları ve açık işleri bilerek kaldığı yerden kesintisiz devam edebilmesini sağlamak.

---

## 1. Yönetici Özeti & Proje Kimliği

| Alan | Değer |
| :--- | :--- |
| **Oyun Adı** | **Jingle Souls** |
| **Tür & Kimlik** | 3. Şahıs Omuz Kamerası (TPS) · Dark Christmas Souls / Sekiro Aksiyon Arena Oyunu |
| **Proje Kök Dizini** | `/Users/alperbaris/Desktop/CODE/GameJam` *(Git deposu **değildir**)* |
| **Teknoloji Yığını** | Three.js `^0.172.0` (saf ES Modules, harici fizik motoru yok) · Vite `^6.2.0` · Electron `^45.8.2` · `electron-builder ^26.18.0` |
| **Legacy Paket Adı** | `package.json` içi `"name": "mgs4-virtual-range-tps"`, `electron-builder.yml` içi `appId: com.gamejam.jinglesouls` |
| **Oynanış Kapsamı** | **5 Dalgalı Kampanya** (Dalga 5'te 666 HP **Grinch** Final Boss + `YOU SAVED CHRISTMAS!` zafer ekranı) + **Boş Test Arenası** (`sandbox` modu) |
| **Ses & Müzik** | 3 fazlı **150 BPM** adaptif orkestral *Dance of the Sugar Plum Fairy* Souls müziği (`-14.0 LUFS` eşit seslilik, 6 `.webm` dosya) + **85 adet gerçek kayıtlı CC0 Sekiro/Souls foley SFX** (`public/audio/sfx/`) + Santa `"Ho Ho Ho!"` zafer kahkahası |
| **Geliştirme Araçları** | 6 modüllü, kaynak koda kalıcı yazabilen **Developer Toolbox** (`` ` `` / `"`) + Masaüstünde anlık derleyip tam ekran açan [Jingle Souls.command](file:///Users/alperbaris/Desktop/Jingle%20Souls.command) |
| **Güncel Derleme Durumu** | `dist/` **27 Ara 21:24** itibarıyla **güncel**. Ancak `release/` içindeki `.dmg` ve `.exe` dosyaları **ESKİ** (bkz. Bölüm 7). |

---

## 2. Projenin Kronolojik Evrimi (Neden Kod Bugünkü Halinde?)

Bu proje 26–27 Aralık 2026 tarihlerinde **2 gün içinde 35 oturumda** hızlı bir Game Jam iterasyonuyla evrildi. Kod tabanında yer alan bazı eski isimlerin (`mgs4-virtual-range-tps`, `TacticalCharacter.js`, `ChristmasColosseumApp`, `window.__VR_GAME__`, `mode = 'endless'`, kullanılmayan `TerrainSystem.js` / `TelekinesisSystem.js`) sebebini anlamak için projenin 5 fazını bilmek kritik önemdedir:

### Faz 0 — Başlangıç Sohbeti (26 Ara 14:55 · `ege ile oyun`)
- Oyun üretim mimarisi (Game Loop, Artstyle, Kodlama, Fizik, Adaptif Müzik, Greybox → Vertical Slice → Polish) üzerine kavramsal sohbet.

### Faz 1 — MGS4 Virtual Range Beyaz Sis Prototipi (26 Ara 15:47–17:18)
1. **Açık Dünya Temeli:** `WASD` + omuz kamerası + Pointer Lock + `Q/Tab` omuz değişimi + prosedürel engebeli, beyaz sisli, VR ızgaralı açık dünya ([TerrainSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/TerrainSystem.js), [Noise.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/Noise.js)) ve koyu taktiksel karakter ([TacticalCharacter.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/TacticalCharacter.js)) ile başlandı.
2. **Noel Konseptine İlk Kırılım:** Karakterin tabancası kaldırılıp kırmızı-beyaz sarmal **Noel Bastonu Kılıcı** ([CandyCaneSword.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/CandyCaneSword.js)) eklendi.
3. **Taktiksel Santa, 3 Parçalı Geyikler & Telekinezi:** 4'lü kılıç kombosu (`30/30/30/45`), `U`-kabza tutuşu, 3 ayrılabilir parçalı (arka/ön/kafa) ren geyikleri ve [TelekinesisSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/TelekinesisSystem.js) (1 sn şarjlı fırlatma + 3 ısırıkta yeme) eklendi.
4. **Sekiro Parry & Candy Rifle:** Sağ tık Sekiro deflect + Mode 3 **Candy Rifle** (konfeti konili şeker atışı + `0` self-damage TF2 Rocket Jump yapan dev şeker roketi) eklendi.

### Faz 2 — Blender Boss Modeli & Developer Toolbox (26 Ara 16:35–16:53)
- Kullanıcının yüklediği konsept görseli baz alınarak **Blender 5.3 CLI** Python betiğiyle ([build_green_monster.py](file:///Users/alperbaris/Desktop/CODE/GameJam/assets/blender/build_green_monster.py)) `6.832` üçgen, `28` kemikli, 5 animasyonlu (`Idle/Walk/Attack/Roar/Death`) low-poly **Krampus/Grinch** modeli (`public/models/green_monster.glb`) üretildi ve [GreenMonsterSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/GreenMonsterSystem.js) ile oyuna eklendi.
- ESC altındaki konsol tuşuyla açılan, Vite dev middleware ([vite.config.js](file:///Users/alperbaris/Desktop/CODE/GameJam/vite.config.js)) üzerinden `DEFAULT_MATH` bloğuna kalıcı yazabilen **Terminal Black & Green Developer Toolbox** ([developerToolbox.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/ui/developerToolbox.js)) kuruldu.

### Faz 3 — Arena & Wave Mimarisine Pivot + Masaüstü Paketleme (26 Ara 16:57–17:21)
- Açık dünya yerine **Gece Karlı Yılbaşı Kolezyumu** (`36m` yarıçap) ve [WaveDirector.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/WaveDirector.js) eklendi.
- Telekinezi kaldırıldı; yaptığı tüm işlevler bastonun ucundan uzayan **Candy Cane Hook** ([CaneHookSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/CaneHookSystem.js)) sistemine devredildi.
- Electron ([electron/main.cjs](file:///Users/alperbaris/Desktop/CODE/GameJam/electron/main.cjs)) ve [electron-builder.yml](file:///Users/alperbaris/Desktop/CODE/GameJam/electron-builder.yml) kurulup oyuna resmen **Jingle Souls** adı verildi.

### Faz 4 — Savaş Derinleştirme, Dağ Zirvesi Arenası & Görsel/İşitsel Kimlik (26 Ara 17:28–20:23)
Bu fazda oyunun bugünkü çekirdeği oturdu (bir kısmı paralel oturumlarda geliştirildi):
- **4 Silah & 4 Geyik Ekosistemi:** [StaffWeaponSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/combat/StaffWeaponSystem.js) (Noel Elfleri + Kar Küresi Kalkanı) eklendi; 4 geyik türü (Normal/Attack/Snow/Explosive) sabit HP ve özel Kanca RMB dönüşümleriyle (yeme / kanlı 3'lü sniper burst / 8 buz mızrağı / 3s el bombası) ayrıştırıldı; düşmanların etrafında dönme (orbiting) sorunu çözülüp sürü ayrışması (angular fan-out) eklendi.
- **Hareket & Duruş Cilası:** Üst/alt vücut ayrımı (`50°` bel eşiği turn-in-place) + kırık dizli sol bacak önde atletik duruş eklendi. Ardından **koşma (sprint) tamamen kaldırıldı** (`Shift` = yalnızca Dodge Dash), yürüme hızı `×1.2` artırıldı, arena `36m → 19.2m`'ye daraltıldı, saldırmayan geyikler yavaşlatıldı, Orta Tık Lock-On eklendi.
- **Adaptif Souls Boss Müziği:** Önce 128 BPM bestelenen *Dance of the Sugar Plum Fairy* Souls orkestrasyonu, kullanıcı geri bildirimi üzerine **150 BPM** karanlık/agresif Phrygian + yaylı trilleri & staccato + sıfır dB sıçramalı (`-14.0 LUFS`) 3 paralel stem'e ([MusicSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/audio/MusicSystem.js)) dönüştürüldü.
- **Boş Test Arenası (`sandbox`):** Boss/mekanik testi için dalgasız arena ve `B/N/X/R/G` kısayolları eklendi.
- **Grinch Boss Yeniden İnşası & Dağ Zirvesi Dönüşümü:**
  - Grinch `666 HP` ile 7 hareketli (sonra Move 5 **Grab Attack** eklenerek 8 davranışlı) Boss AI'ına kavuştu; yürüme hızı `3.6 → 5.4 m/s`, Slam Attack `120°` koni (`7.4m → 14.8m`) yapıldı.
  - Kolezyum kaldırılıp **Gandalf vs. Balrog (Zirak-Zigil) / DS3 Iudex Gundyr** esintili **Karlı Dağ Zirvesi Arenası** (`~190°` dağ duvarı + 3 mağara + 6 düzensiz kaya + `~170°` açık uçurum + GD falez çıkıntısında sütlü **Kurabiye Adam Site of Grace Bonfire** + 10 duvar meşalesi + güney uçurum Aurora'sı) inşa edildi.
- **Büyük Cila Dalgası:**
  - `GLTFLoader` nokta temizleme bug'ı (`UpperArm.R` → `UpperArmR`) çözülüp Grinch'in tüm animasyonları abartılı tam-vücut pozlarına çıkarıldı.
  - **Kanca (`Hook`) ayrı silah olmaktan çıkarılıp evrensel `F` hızlı yeteneği yapıldı**; silahlar `1` Kılıç · `2` Tüfek · `3` Asa olarak yeniden numaralandırıldı.
  - Kampanya **5 dalga** ile sınırlandı + `YOU SAVED CHRISTMAS!` zafer ekranı + CC0 Santa `"Ho Ho Ho!"` kahkahası eklendi.
  - Santa klasik kürklü kırmızı Noel Baba'ya + ağırlaştırılmış 9×13 **Verlet kumaş pelerine** yükseltildi; 4 geyik low-poly detaylandırıldı; Kar Küresi Kalkanı kristal üfleme cam + 156 dönen kar tanesine çevrildi.
  - Tüm arayüz yerel `Cinzel` & `Cormorant Garamond` fontlarla **Karanlık Noel Gotik Souls HUD** ve kutusuz **Jingle Souls Ana Menü** tasarımına taşındı.
  - Vuruş hissi (hit-stop, yönlü kıvılcım/parçacık, kamera geri tepmesi), Grinch Dash parry'de anında durma, ve masaüstü tam ekran başlatıcı [Jingle Souls.command](file:///Users/alperbaris/Desktop/Jingle%20Souls.command) eklendi.
  - *(Not: Paralel ajanların `index.html` ve `style.css`'i farklı dakikalarda güncellemesi yüzünden sol-üst SVG ambleminin tam ekranı kapladığı anlık bir glitch yaşandı ve explicit boyut + CSS senkronizasyonuyla giderildi.)*

### Faz 5 — Windows `.exe` & Final Hissiyat / Bugfix Dalgası (27 Ara 01:35–21:27)
1. **Windows Portable `.exe`:** `electron-builder.yml` `zip → portable` yapıldı (`release/Jingle Souls-1.0.0-win-x64.exe`).
2. **Camera & Lock-On Toolbox:** Normal / Aim / Lock-On kamera yükseklikleri, FOV ofsetleri ve yakın mesafe boss lock-on dönme freni eklendi (`camera_lockon` modülü).
3. **3 Yazısız Dark Souls Noel Logosu:** `bonfire_blade`, `antler_crown`, `dark_bell` (kare + şeffaf cutout PNG'ler) üretilip Toolbox'a canlı seçici (`game_logo` modülü) eklendi.
4. **Sekiro / Souls Gerçek Foley SFX Revizyonu:** Tüm arcade oscillator synth SFX'ler sökülüp **85 adet gerçek kayıtlı CC0 foley `.webm`** + soğuk taş avlu konvolüsyon yankısı (`ConvolverNode`) + 5 kategorili Toolbox SFX test paneline geçildi.
5. **Boss & Parry İnce Ayarları:**
   - Boss Move 2 Jump yarıçapı `4.0 → 5.5 × scale` büyütüldü (araziye oturan polar grid halka).
   - Parry aktif penceresi `1.0s → 0.55s` kısaltıldı, `0.18s` input buffer + `0.10s` tap alt sınırı + başarılı deflect'te `0s` cooldown + `rawDt` hit-stop ayrımı eklendi.
   - Boss görsel uyarıları (`heavy`, `unparryable`, `grab`) vuruş anına kadar doğrusal (`0 → 1`) parlayacak şekilde düzenlendi ve kesin renk kodlarına ayrıldı (`#eb8900` Heavy/Dash, `#e3eb00` Jump, `#ff0820` Grab, sabit yeşil Heal).
6. **Kritik Bugfix'ler (27 Ara Akşamı):**
   - Toolbox'ta alakasız bir slider oynatınca müzik sesinin sıfırlanması (`onlyKeys` scoped apply + `syncExternalSettings` çift yönlü senkron) düzeltildi.
   - `ESC` basılı tutulduğunda menünün açılıp kapanması (`repeat` bloklama + Electron `before-input-event`) düzeltildi.
   - Mode 2 Candy Rifle namlusunun çömelme/dönüşte sağa-aşağı sapması giderilip tam dünya-uzayı nişan vektörüne kilitlendi (`< 0.05°`).
   - Menü veya Toolbox'tan çıkınca cursor'un fare modunda kalması Electron `preload.cjs` / `main.cjs` `userGesture` IPC köprüsü, `body.is-gameplay-active`, Chromium 1.25s ESC bekleme köprüsü ve `.menu-overlay.is-visible` CSS kapsamıyla çözüldü.

---

## 3. Güncel Oynanış Tasarımı & Kesin Sayısal Spesifikasyonlar (Ground Truth)

Aşağıdaki tüm sayılar doğrudan güncel `src/` kaynak dosyalarından doğrulanmıştır.

### 3.1. Oyun Modları ve Dalga Kuralları ([WaveDirector.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/WaveDirector.js))
- **5 Dalgalı Kampanya (kodda `mode === 'endless'`, `MAX_WAVES = 5`):**
  - **Dalga 1–4 Başlangıcı:** Dış halkada **3 Normal Geyik** + orta alanda **3 Saldırı Geyiği**.
  - **Aktif Dalga Periyodik Takviyeler:**
    - Her **10 sn:** Rastgele noktada `1` **Saldırı Geyiği**
    - Her **20 sn:** Ortada `1` **Kar Geyiği**
    - Her **40 sn:** Ortada `1` **Patlayıcı Geyik**
    - *(Aynı ana denk gelince öncelik sırası: Explosive → Snow → Attack)*
  - **Canlı Geyik Sınırı (Cap):** Normalde maks. **8** canlı geyik; Grinch sahnedeyken maks. **4** canlı geyik.
  - **Dalga Bitişi (Dalga 1–4):** Arenada **0 canlı geyik (Normal Geyikler dahil!) ve 0 canlı boss** kaldığında dalga biter (`+15 HP` bonus, `3.8s` ara).
  - **Dalga 5 (Final Boss):** **Grinch (666 HP)** + dış halkada **2 Normal Geyik** (hem Santa ısırığı hem Grinch iyileşmesi için). Grinch öldüğü anda kampanya kazanılır → 2 saniyelik kutlama sekansı (kalan geyikler temizlenir, Santa hasar/uçurum korumalıdır, zafer stinger'ı + 2. saniyede `santa_ho_ho_ho.webm` çalar) → tam ekran İngilizce **`YOU SAVED CHRISTMAS!`** zafer ekranı açılır (`TIME / WAVES / KILLS / SCORE`, tek buton `PLAY AGAIN`).
- **Boş Test Arenası (`mode === 'sandbox'`):**
  - Otomatik dalga, geyik ve boss spawn'ı tamamen kapalıdır; arenanın kendisi birebir aynıdır.
  - **Sandbox Kısayolları:** `B` Grinch Boss Spawn · `N` Normal Geyik Spawn · `X` Tüm Varlıkları Temizle · `R` Full Heal · `G` God Mode aç/kapa.

### 3.2. Oyuncu Hareketi, Kontroller & Silahlar ([PlayerController.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/PlayerController.js), [InputManager.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/input/InputManager.js))
- **Temel Statlar:** `100 HP`, yürüme hızı `5.88 m/s` (**koşma/sprint yok**), çömelme `2.65 m/s`, zıplama `8.6 m/s` (coyote time + jump buffer), yerçekimi `24.0 m/s²`.
- **Dodge Dash (`Shift`):** Basıldığı anda `18.5 m/s` hızla `0.22s` atılma, `0.22s` dodge i-frame (`dashInvulnTimer` — normal hasarlardan ve Grinch Jump/Grab'den korur ama **Heavy saldırılar dodge i-frame'i deler!**), `0.85s` cooldown.
- **Vücut Mekaniği:** Üst gövde sürekli nişan yönüne bakar; alt gövde/bacaklar bel dönüşü `50°`'yi (`WAIST_TURN_THRESHOLD`) aşınca turn-in-place adımıyla hizalanır.
- **Genel Kısayollar:** `WASD` Hareket · `Shift` Dodge Dash · `Space` Zıpla · `C`/`Ctrl` Çömel · `Q`/`Tab` Omuz Değiştir · `Orta Tık (MMB)` Target Lock-On (saldırgan öncelikli, ölünce en yakına otomatik geçiş) · `E` Kurabiye Adam Bonfire iyileşme / Kancadaki geyiği bırak · `H` Nişangah gizle · `` ` `` / `"` Developer Toolbox · `ESC` Duraklat / Menü Geri.

| Mod / Tuş | Birincil (LMB) | İkincil (RMB) | Önemli Teknik Notlar |
| :--- | :--- | :--- | :--- |
| **`1` · Noel Sword Cane** | **4 Vuruşlu Kombo** (CD yok): 3 hafif (`30 DMG`, `0.50s`) → 1 bitirici (`45 DMG`, `0.75s`) | **Sekiro Hold-to-Parry:** Maks `0.55s` pencere, min `0.10s` tap latch, bırakınca anında biter. `0.18s` input buffer. Boşa giderse `0.35s` CD; **başarılı deflect'te `0s` CD** + `0.24s` post-parry invuln | `rawDt` ile hit-stop'tan bağımsız. Santa bastonu ters `U`-kabzasından tutar. |
| **`2` · Candy Rifle** | **Ambalajlı Şeker** (`10 DMG`, `0.50s` CD, konfeti konisi) | **Dev Şeker Roketi** (`100 AoE DMG`, `5.8m` yarıçap, `6.0s` CD, **`0` self-damage** + güçlü **TF2 Rocket Jump**) | Yürüme `5.58 m/s`. Namlu dünya-uzayı nişan vektörüne `< 0.05°` kilitli. |
| **`3` · Santa Staff** | **Noel Elfleri (Basılı Tut):** `2 elf/sn`, `15 DMG`, `17.5m` orta menzil, hafif güdümlü (`2.65 m/s` yürüme) | **Cam Kar Küresi Kalkanı (Basılı Tut):** `2.55 m/s` yürüme. Temel saldırıları `0` hasarla sektirir; ağır/patlayıcı darbe hasar vermeden kalkanı kırar. Bırakma/kırılma sonrası `5.0s` CD | Kristal üfleme cam GLSL shader + 156 dönen kar tanesi + 8 rüzgar şeridi. Grinch Move 5 Grab kalkanı deler ve kırar! |
| **`F` · Candy Cane Hook** *(Evrensel Hızlı Yetenek)* | Geyik eldeyken: **Basılı Tut (`≤ 1.0s`) & Bırak = Fırlat** (3/2/1 parça = `60/40/20 DMG`; parça azaldıkça hızlanır: `11.5–25` / `16.5–37` / `22.5–52 m/s`) | Geyik eldeyken: **Türe Özel Dönüşüm** (bkz. tablo 3.3) | Herhangi bir silahtan `F` ile anında atılır (`27m` menzil, aksiyon sonrası **`3.0s` CD**). Grinch'e atılınca `35 DMG` + stagger + Santa'yı boss'a grapple eder. Grinch'in iyileşmek için tuttuğu geyiğe öncelikli kilitlenir! |

### 3.3. Geyik Düşmanları — 4 Varyant ([ReindeerSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/ReindeerSystem.js))
Tüm dalgalarda can değerleri **sabittir** (`statMult = 1.0`).

| Varyant | Sabit HP | Dolaşma / Kaçış / Charge Hızı | Saldırı & Özel Mekanik | Kanca (`F`) ile Tutulunca `RMB` Aksiyonu |
| :--- | :---: | :---: | :--- | :--- |
| **Normal Geyik** (`normal`) | **40** | `2.3–3.5` / `4.6` / `0` m/s | **Pasif**, Santa'ya saldırmaz. **Tek yenebilir tür.** Dalga bitimi için temizlenmelidir. | **3 Isırıkta Yeme** (Arka → Ön → Kafa): her ısırık **`+30 HP`**. |
| **Saldırı Geyiği** (`attack`) | **50** | `3.2–3.5` / `5.0` / `17.5` m/s | Orta menzilden hızlı boynuz hücumu (**`25 DMG`**), vuruş/ıska sonrası hemen kaçar (hit-and-run). | **Kanlı 3 Parçaya Bölünme** → `LMB` 3'lü **Sniper Burst** (`20 × 3 = 60 DMG`, `70–118 m/s`, `0.105s` aralık). |
| **Kar Geyiği** (`snow`) | **30** | `3.3–3.6` / `5.2` / `17.5` m/s | Hit-and-run (`25 DMG`) + arkasında `3.0s` parlayan buz izi bırakır (**`6 DMG / 0.5s` DoT** + **`%45` yavaşlatma** + buzlu ekran vignette'i). | **Dikenli Donmuş Geyik:** Fırlatılıp çarpınca `60` direkt hasar + yatay düzleme paralel **8 kristal buz mızrağı** (`25 DMG`, `34 m/s`, `19m` menzil; Santa'ya hasar vermez). |
| **Patlayıcı Geyik** (`bomber`) | **60** | `4.2–4.4` / `6.2` / `22.8` m/s | Çok hızlı hit-and-run; temasta **patlar** (`60 DMG` + Santa ve yakındaki geyiklere knockback). | **3.0s Pişirilebilir Bomba Fitili:** Nişangah üstünde sayaç çıkar; süre dolunca elde veya havada patlar (**`100` düşman / `60` Santa AoE hasarı**). |

### 3.4. Final Boss — Grinch (`666 HP`, `5.4 m/s`, [GreenMonsterSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/GreenMonsterSystem.js))

| Hareket | Tetik Koşulu | Hasar & Alan | Savunma / Karşı Önlem | Görsel Uyarı & Kesin Renk Kodu |
| :--- | :--- | :--- | :--- | :--- |
| **Move 1: 3'lü Melee Kombo** (`move1_combo`) | Yakın menzil | Hit 1 Sağ (`20`), Hit 2 Sol (`20`), **Hit 3 Çift El Heavy (`40`)** | Hit 1–2: Parry / Roll / Shield. **Hit 3 Heavy: Roll edilemez!** Parry veya Shield gerekir. **3/3 Parry → `4.0s` Stunned Idle!** | Hit 3'te üst **Heavy** elmas ikonu + 3D el/göz parıltısı **`#eb8900`** (doğrusal parlama `0 → 1`) |
| **Move 2: Jump Attack** (`move2_jump`) | Uzak menzil (gap-closer) | **`35 DMG`**, iniş yarıçapı **`5.5 × scale`** (araziye oturan polar grid halka) | **Parry edilemez!** Dodge Roll (`Shift`) veya Kar Küresi Kalkanı gerekir. | Üst **Unparryable** ikonu + zemin halkası + 3D el/göz/şok dalgası **`#e3eb00`** (doğrusal parlama) |
| **Move 3: Dash Attack** (`move3_dash`) | Orta menzil (en fazla `3` zincir, sonra anti-repeat kilidi) | **`25 DMG`** (içinden geçip dönerek tekrar gerilir) | Parry, Roll veya Shield. **Parry'lenince Grinch temas sınırında anında durur**, zincir iptal olur ve `0.85s` forced stagger yer! | Üst prompt **YOK**; yalnızca 3D el/göz parıltısı ve partiküller **`#eb8900`** |
| **Move 4: Slam Attack** (`move4_slam`) | Yakın / Orta (`≤ 15.4 × scale`) | **`35 DMG`**, `1.2s` wind-up, **`120°` (±60°) ön koni**, menzil **`14.8 × scale`** | **Ağır saldırı sayılmaz**; Parry, Roll veya Shield ile karşılanabilir. | Araziye oturan 3D `120°` turuncu-kızıl dolan koni + 2 kademeli yelpaze patlama |
| **Move 5: Grab Attack** (`move5_grab`) | Yakın / Orta menzil (anti-repeat kilitli, hyper-armor) | Yakalayıp öne uzağa fırlatır → **Dağ duvarı/kayaya çarpınca `60 DMG`**, açık kar zemini `0 DMG`, uçurum = anında ölüm | **Parry edilemez ve Kar Küresi Kalkanı'nı delip kırar (`5s` CD)!** Yalnızca **Dodge Roll (`Shift`)** ile kaçılır. | Üst sekizgen **Grab** pençe ikonu + 3D el/göz/patlama **kıpkırmızı `#ff0820`** (sadece Grab'e özel, doğrusal parlama) |
| **Move Walk** (`move_walk`) | Nadir ağırlık | — | `≥ 3s` veya yakın menzile kadar yaklaşır. | — |
| **Move Backdash** (`move_backdash`) | Hızlı yoğun hasar alınca ağırlık artar | — | Geri sıçrama. | — |
| **Healing Move** (`move_heal`) | `< %50 HP`, Santa yakın değil, öncesinde `≥ 3` farklı hareket, arenada Normal Geyik varsa | Geyiği yakalayıp yer → **`+100 HP`** | Yeme sırasında (`~2.4s`) Santa **`F` Kanca** ile geyiği çekerse iyileşme iptal olur ve Grinch stagger yer! | Üst yeşil **`+`** ikonu (sabit nabız stili, doğrusal parlama yok) |

### 3.5. Arena, Aydınlatma & Bonfire ([ArenaSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/ArenaSystem.js), [AtmosphereSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/AtmosphereSystem.js))
- **Geometri:** `ARENA_RADIUS = 19.2m` organik çok harmonikli dağ zirvesi platosu (`getBoundaryRadiusAt`), kırık antik taş döşeme + kar zemini, **6 düzensiz kar kaplı kaya kütlesi** (eski sütunların yerini aldı).
- **Yarım Hilal Duvar & Uçurum Ayrımı:**
  - Kuzeyde `~190°` tırmanılamaz/zıplanamaz sarp kayalık duvar, **3 oyulmuş mağara portalı**, **10 açılı duvar meşalesi apliği** + **6 mağara mangalı** (3 katmanlı alev + 160 tek-draw-call yükselen kor + 7 sıcak titreyen nokta ışık).
  - Güneyde `~170°` tamamen açık uçurum + bulut denizi + 16 uzak karlı dağ zirvesi + **3 GPU-shader Aurora Borealis perdesi** ve uçurum kenarından arenaya vuran hareketli zümrüt-turkuaz-mor aurora ışıkları + hafif `340` parçacıklı kar yağışı.
  - **Seçici Uçurum Bariyeri:** Grinch ve canlı AI geyikler görünmez duvarla zirvede tutulur (Grinch zıplama hedefleri dahil); **Santa** yürüyerek/dash/fırlatmayla uçurumdan düşebilir (`y < -16.5` = anında ölüm), **fırlatılan geyikler** de uçurumdan aşağı fırlatılıp ring-out edilebilir.
- **Kurabiye Adam "Site of Grace" Bonfire:** Güneydoğu uçurumunda (`48.6°`) dar taş köprüyle bağlı dış falez çıkıntısı üzerinde süt havuzunda durur. `E` ile etkileşime geçince sütlü VFX + ses + diz çökme animasyonuyla tam iyileşme sağlar; Santa ölünce yeniden doğma/başlama noktası burasıdır.

---

## 4. Teknik Mimari & Dosya Haritası

```mermaid
flowchart TD
    INDEX["index.html + src/style.css"] --> MAIN["src/main.js (ChristmasColosseumApp · Game Loop & Hit-Stop)"]
    MAIN --> WORLD["Dünya: ArenaSystem + AtmosphereSystem + ParticleBursts"]
    MAIN --> ENEMIES["Düşmanlar: WaveDirector + ReindeerSystem + GreenMonsterSystem"]
    MAIN --> PLAYER["Oyuncu: PlayerController + TacticalCharacter + CandyCaneSword"]
    MAIN --> COMBAT["Silahlar: CaneHookSystem + CandyWeaponSystem + StaffWeaponSystem"]
    MAIN --> CAMIN["Girdi & Kamera: InputManager + ShoulderCamera"]
    MAIN --> AUDIO["Ses: AmbientAudio (85 CC0 Foley) + MusicSystem (3-Phase 150 BPM)"]
    MAIN --> UI["Arayüz: HudController + developerToolbox.js (6 Modül)"]
    ELECTRON["electron/main.cjs + electron/preload.cjs"] --> MAIN
    VITE["vite.config.js (/__toolbox/save & delete-module)"] --> UI
```

### Aktif Kaynak Dosyalar (Import Grafiğine Göre Doğrulanmış)

| Dosya | Satır | Sorumluluk |
| :--- | :---: | :--- |
| [main.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/main.js) | 1.535 | Ana orkestratör (`ChristmasColosseumApp`, `window.__VR_GAME__`), Three.js renderer, `hitStop` (`dt` vs `rawDt`), oyun durumu (title / playing / paused / dead / victory / sandbox), sistemler arası callback bağlantıları, `syncExternalSettings`. |
| [GreenMonsterSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/GreenMonsterSystem.js) | 3.941 | `green_monster.glb` yükleme (`SkeletonUtils.clone`), 8 davranışlı Grinch AI, karakter-uzayı prosedürel iskelet çözücüsü, araziye oturan Slam koni & Jump halka geometrileri, doğrusal `promptProgress`, el/göz parıltıları. |
| [ReindeerSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/ReindeerSystem.js) | 2.598 | 4 geyik varyantı low-poly 3 parçalı mesh'ler, hit-and-run + sürü ayrışımı AI, Snow trail DoT, 8 kristal buz mızrağı, Explosive bomba fitili, fırlatılma & uçurum ring-out fiziği. |
| [developerToolbox.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/ui/developerToolbox.js) | 2.527 | 6 modüllü tek pencere Dev Toolbox (`game_logo`, `wave_director`, `spawner`, `camera_lockon`, `atmosphere`, `music`), `DEFAULT_MATH` markers, scoped `applyLiveMathToGame(state, onlyKeys)`, A/B karşılaştırma, SFX audition paneli, logo önizleyici. |
| [TacticalCharacter.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/TacticalCharacter.js) | 2.340 | Klasik kürklü Santa 3D rig'i, 2 parçalı omurga/göğüs aim tracking, 2-kemikli sagital bacak IK duruşu, **9×13 Verlet kumaş pelerin** (`SantaCapeCloth`), 3 silah tutuşu + Rifle dünya-uzayı namlu hizalaması + Grab/Throw/Bonfire pozları. |
| [ArenaSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/ArenaSystem.js) | 1.998 | Dağ zirvesi platosu, 6 düzensiz kaya, ~190° dağ duvarı + 3 mağara + 10 duvar meşalesi + 6 mangal + 160 kor kıvılcımı, seçici uçurum bariyeri, GD Kurabiye Adam Bonfire köprüsü/falezi, bölge bazlı spawn yardımcıları. |
| [HudController.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/ui/HudController.js) | 1.807 | Kutusuz Jingle Souls Ana Menü + ESC Duraklatma + `AYARLAR`/`KONTROLLER` alt ekranları + klavye navigasyonu, Hibrit Souls HUD (sol üst Santa HP + sarı gecikmeli iz, alt-orta 3'e kadar Boss Bar, 3 silah slotu, 5 dairesel cooldown küresi), dünya-projeksiyonlu peril ikonları (`--prompt-p`), `YOU SAVED CHRISTMAS!` konfeti canvas'ı. |
| [AmbientAudio.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/audio/AmbientAudio.js) | 1.529 | Örnek tabanlı (sample-driven) Web Audio foley motoru: 85 CC0 `.webm` + `santa_ho_ho_ho.webm`, background prefetch, öncelikli decode, anti-repetition round-robin, pitch/filter/pan mikro-varyasyonu, `ConvolverNode` soğuk taş avlu yankısı, `MusicSystem` ile paylaşılan `AudioContext`. |
| [StaffWeaponSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/combat/StaffWeaponSystem.js) | 1.514 | Mode 3: 3D uçan güdümlü Noel Elfleri + çift yüzlü Fresnel/Aurora GLSL shader'lı kristal üfleme cam Kar Küresi Kalkanı, 156 kar tanesi, 8 rüzgar şeridi, zemin buz sarmalı. |
| [ParticleBursts.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/ParticleBursts.js) | 1.475 | Havuzlanmış 3D VFX (`≤ 440` parçacık sınırı): yönlü kıvılcım çizgileri, 8 ışınlı darbe flaşları, X-cleave savurma izleri, şok halkaları, cam kırıkları (`spawnGlassShatter`), kan/kar/süt/konfeti efektleri. |
| [CaneHookSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/CaneHookSystem.js) | 1.258 | Evrensel `F` Kanca teleskopik animasyonu, hedef tarama/önceliklendirme, geyik tutma/şarjlı fırlatma/yeme/3'lü sniper burst/dondurma/bomba kurma ve boss grapple. |
| [PlayerController.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/PlayerController.js) | 1.083 | Kamera-bağıl WASD, bel/pelvis ayrımı, Dodge Dash, 4'lü kılıç kombosu, `0.55s` parry durum makinesi + `0.18s` buffer, boss grab/throw duvar çarpışması (`60 DMG`), frost slow/DoT, ölüm/bonfire dirilme. |
| [InputManager.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/input/InputManager.js) | 636 | Pointer Lock yaşam döngüsü, Electron `window.jingleDesktop.requestPointerLock()` köprüsü, `ESC` auto-repeat ve 1.25s Chromium bekleme koruması, `body.is-gameplay-active` imleç gizleme, klavye/fare/tekerlek/sandbox kısayolları. |
| [AtmosphereSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/AtmosphereSystem.js) | 566 | Gece dağ gökyüzü, yıldızlar, dolunay, 3 GPU-shader güney uçurum Aurora perdesi + dinamik uçurum/meşale ışıkları, 16 uzak zirve, bulut denizi, 340 kar parçacığı. |
| [CandyWeaponSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/combat/CandyWeaponSystem.js) | 509 | Mode 2: Ambalajlı şeker mermileri + konfeti konisi + Dev Şeker Roketi (`100 AoE DMG`, TF2 Rocket Jump). |
| [MusicSystem.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/audio/MusicSystem.js) | 463 | 3 fazlı `51.200s` sample-locked (`-14.0 LUFS`) constant-power crossfade müzik motoru (`wave` / `boss1` / `boss2`) + 3 stinger + pause/death low-pass boğma. |
| [ShoulderCamera.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/camera/ShoulderCamera.js) | 455 | Omuz kamerası, Normal/Aim/Lock-On yükseklik & FOV profilleri, yakın mesafe lock-on dönme freni + ölü bölge, arena duvar/kaya çarpışma kaçınması, sarsıntı & recoil punch, başlık ekranı sinematik açısı. |
| [CandyCaneSword.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/player/CandyCaneSword.js) | 418 | 1.25m parlak sarmal baston kılıç mesh'i, Catmull-Rom savurma izi, parry parıltı halkası (`rawDt` sönümleme). |
| [WaveDirector.js](file:///Users/alperbaris/Desktop/CODE/GameJam/src/world/WaveDirector.js) | 394 | 5 dalgalı kampanya + `sandbox` modu, bölge spawn kuralları, 10s/20s/40s takviye zamanlayıcıları, 8/4 geyik limiti, zafer tetikleyici. |
| [index.html](file:///Users/alperbaris/Desktop/CODE/GameJam/index.html) / [style.css](file:///Users/alperbaris/Desktop/CODE/GameJam/src/style.css) / [toolbox.css](file:///Users/alperbaris/Desktop/CODE/GameJam/src/ui/toolbox.css) | 786 / 3.980 / 794 | Tam ekran menüler, Hibrit Noel Gotik Souls HUD, yerel `Cinzel`/`Cormorant Garamond` fontlar, Terminal Black & Green Toolbox stilleri. |
| [electron/main.cjs](file:///Users/alperbaris/Desktop/CODE/GameJam/electron/main.cjs) + [preload.cjs](file:///Users/alperbaris/Desktop/CODE/GameJam/electron/preload.cjs) | 369 + 6 | Privileged `app://jingle-souls` protokolü, Pointer Lock/Fullscreen izinleri, single-instance + `--fullscreen`/`--reload`, `ESC` auto-repeat engeli, `jingle:request-pointer-lock` IPC (`userGesture: true`). |
| [vite.config.js](file:///Users/alperbaris/Desktop/CODE/GameJam/vite.config.js) | 126 | Dev-server `/__toolbox/save` ve `/__toolbox/delete-module` kaynak kodu kalıcılık middleware'i. |

### Ölü / Artık (Import Edilmeyen) Dosyalar
Aşağıdaki dosyalar projede duruyor ancak **hiçbir aktif modül tarafından import edilmiyor** (MGS4 açık dünya döneminden kalma):
- `src/world/TerrainSystem.js` (340 satır) & `src/world/Noise.js` (135 satır)
- `src/player/TelekinesisSystem.js` (283 satır)
- `release/Jingle Souls-1.0.0-win-x64.zip` (26 Ara 17:15'ten kalma eski zip; Windows hedefi `portable` `.exe`'ye geçti)

### Statik Asset Envanteri (`public/` ve `assets/`)
- `public/models/green_monster.glb` (1.07 MB) ← kaynak Blender pipeline: `assets/blender/build_green_monster.py` + `green_monster.blend`
- `public/audio/`: `stem_wave_base.webm`, `stem_boss_phase1.webm`, `stem_boss_phase2.webm`, `stinger_boss_enter.webm`, `stinger_phase2.webm`, `stinger_victory.webm`, `santa_ho_ho_ho.webm`
- `public/audio/sfx/`: **85 adet** CC0 gerçek kayıtlı foley `.webm` + [CREDITS_CC0.txt](file:///Users/alperbaris/Desktop/CODE/GameJam/public/audio/sfx/CREDITS_CC0.txt)
- `public/logos/`: 3 konsept × 2 format (1024×1024 kare + şeffaf cutout PNG): `bonfire-blade`, `antler-crown`, `dark-bell`
- `public/fonts/`: Offline Electron uyumlu self-hosted `cinzel-latin(.ext).woff2` & `cormorant-latin(.ext).woff2`

---

## 5. Çalıştırma, Derleme & Developer Toolbox İş Akışı

| Amaç | Komut / Yol | Not |
| :--- | :--- | :--- |
| **Geliştirme (HMR + Toolbox Save)** | `npm run dev` (`http://127.0.0.1:5173`) | Toolbox `Save` butonu yalnızca Vite dev server'da `src/ui/developerToolbox.js` içine doğrudan yazar (Electron/build modunda `localStorage`'a düşer). |
| **Hızlı Masaüstü Tam Ekran Testi** | Masaüstünde [Jingle Souls.command](file:///Users/alperbaris/Desktop/Jingle%20Souls.command) çift tıkla | `npm run build` (~0.6s) alır ve Electron'u `--fullscreen --reload` ile ayrı pencerede açıp kendi Terminal penceresini kapatır. |
| **Tek Seferlik Masaüstü Önizleme** | `npm run desktop:preview` | `vite build && electron .` |
| **Üretim Paketi (macOS / Windows)** | `npm run dist:mac` · `npm run dist:win` · `npm run dist:all` | `release/` altına `mac-universal.dmg` (ad-hoc imzalı) ve `win-x64.exe` (tek dosya Portable) üretir. |

**Developer Toolbox Modülleri (`` ` `` / `"`):**
1. `game_logo` — **Game Logo Concepts** (Konsept `#1 / #2 / #4 / Classic SVG`, Floating vs. Medallion, boyut, glow, canlı favicon)
2. `wave_director` — **Wave & Boss Director** (Kampanya / Test Arenası geçişi, Next Wave, Boss Spawn, God Mode)
3. `spawner` — **Spawner** (Boss / 4 Geyik türü tek tık spawn, ölçek, mesafe, HP, hız, AI aç/kapa, Clear All)
4. `camera_lockon` — **Camera & Lock-On** (Normal/Lock-On/Aim yükseklik & FOV, Lock-On dönüş hızı/tavan/yakın sönümleme, canlı Stance Preview)
5. `atmosphere` — **Atmosphere & Lighting** (Sis, Kar, Dağ Meşalesi, Uçurum Aurorası, Exposure)
6. `music` — **Audio & Sekiro SFX** (Müzik seviye/faz override, 3 stinger + Santa Ho Ho Ho testi, SFX seviye, Stone Courtyard Reverb, 5 kategorili canlı SFX ses tahtası)

---

## 6. Kullanıcının Tasarım Tercihleri & Çalışma Tarzı (Yeni AI İçin Rehber)

Bu projeyi devralacak yapay zeka modelinin kullanıcıyla uyumunu koruması için önceki 35 oturumdan çıkarılan tutarlı tercihler:
1. **Estetik Çizgi ("Dark Christmas Souls"):** Koyu obsidyen-çam (`#0a110e`), eskitilmiş antik altın (`#cfa24e` / `#ebd08c`), kadife bordo/kızıl (`#9e1626`). Parlak/oyuncak Noel klişelerinden kaçın; **önce Dark Souls / Elden Ring ciddiyeti**, ikinci bakışta zarif Noel ayrıntıları.
2. **Ses & Müzik Karakteri:** Arcade/synth seslerden kesinlikle hoşlanmıyor — **kuru, keskin, çiğ Sekiro/Souls gerçek foley** istiyor. Müzikte neşeli/hafif hava yerine **150 BPM karanlık, gerici, agresif yaylı trilleri ve staccato** istiyor; boss gelince desibel artışı **kesinlikle olmamalı** (`-14.0 LUFS` sabit).
3. **Oynanış Hissi:** Kısa/keskin/tepkisel parry, input buffering, abartılı okunabilir boss animasyonları, metinsiz ikonik ve renk-kodlu tehlike uyarıları, koşma yok (sadece Dodge Dash).
4. **Dil Kuralı:** Oyun içi ana menü, ayarlar, kontroller, duraklatma ve çoğu HUD etiketi **Türkçe**; ancak oyun adı (`JINGLE SOULS`), silah/boss adları ve zafer ekranı (`YOU SAVED CHRISTMAS!`, `PLAY AGAIN`) bilinçli olarak **İngilizce** tasarlandı.
5. **İletişim & Süreç:**
   - Tasarım, görsel veya oynanış mekaniği kararlarında varsayımla koda dalmak yerine önce net, somut seçenekli (önerilen şıkkı işaretli) tasarım soruları sormak gerekiyor.
   - Bağımsız mühendislik ve UX yargısı bekleniyor (gereksiz övgü yok; somut denge/UX riski varsa doğrudan söylemek gerekiyor).
   - Her büyük değişiklikte `npm run build` ile üretim derlemesinin temiz geçtiğini doğrulamak standart pratik.

---

## 7. Kritik Uyarılar, Teknik Tuzaklar & Açık İşler

### A. Acil / Bilinen Açık İşler
1. **Paketli `release/` Dosyaları GÜNCEL DEĞİL!**
   - `release/Jingle Souls-1.0.0-mac-universal.dmg` (**26 Ara 17:14**): Çok eski Kolezyum sürümü — Dağ Zirvesi, Grinch 8 hareketli AI, müzik, Sekiro SFX, 5 dalga zaferi ve tüm 27 Ara güncellemeleri **yok**.
   - `release/Jingle Souls-1.0.0-win-x64.exe` (**27 Ara 01:41**): 27 Aralık öğleden sonraki 8 büyük güncellemeyi (Sekiro foley SFX, Logo konseptleri, Camera Lock-On toolbox, Boss Jump 5.5m, Parry 0.55s, Prompt doğrusal parlama + renkler, Toolbox/ESC/Rifle fix'leri, Menu Exit Cursor Lock) **içermiyor**.
   - Paylaşım/teslim öncesi mutlaka `npm run dist:all` (veya ayrı ayrı `dist:mac` / `dist:win`) alınmalı ve eski `release/Jingle Souls-1.0.0-win-x64.zip` silinmeli.
2. **Final Logo Seçimi & Uygulama İkonları Bekliyor:**
   - 3 konsept (`#1 Bonfire Blade`, `#2 Antler Crown`, `#4 Dark Bell`) şu an Toolbox > `Game Logo Concepts` içinden deneniyor (varsayılan `bonfire_blade`).
   - Kullanıcı kesin logo kararını verdiğinde seçilen konseptten `build/icon.icns` (macOS) ve `build/icon.ico` (Windows) üretilip [electron-builder.yml](file:///Users/alperbaris/Desktop/CODE/GameJam/electron-builder.yml) içine bağlanmalı (şu an varsayılan Electron ikonu kullanılıyor).
3. **Git Versiyon Kontrolü Yok:**
   - Proje klasöründe `.git` yok. Büyük bir değişiklik yapmadan önce `git init` alınması (ve `node_modules/`, `dist/`, `release/` için `.gitignore` eklenmesi) şiddetle önerilir.
4. **Denge & Playtest Kontrolleri (Opsiyonel Cila):**
   - Grinch Move 4 Slam konisinin `14.8m` menzili `19.2m` yarıçaplı arenanın büyük bölümünü kapsıyor; gerçek oynayışta çok baskın hissederse ayarlanabilir.
   - Candy Rifle LMB `10 DMG / 0.50s` (`20 DPS`) dokümandaki birebir değer; oyuncu isterse hasar/hız ince ayarı yapılabilir.
   - Ölü dosyalar (`TerrainSystem.js`, `Noise.js`, `TelekinesisSystem.js`) ve `WaveDirector`/`developerToolbox.js` içindeki artık `wave_firstBossDelay` / `wave_bossInterval` zamanlayıcı alanları temizlenebilir.

### B. Yeni AI Modelinin Mutlaka Bilmesi Gereken 6 Teknik Tuzak
1. **`GLTFLoader` Kemik Adı Temizliği (`GreenMonsterSystem.js`):** Blender'daki noktalı kemik adları (`UpperArm.R`, `Thigh.L`) Three.js yüklerken `UpperArmR`, `ThighL` olur. Ayrıca Three.js `PropertyMixer` sabit keyframe'li kemikleri her karede sıfırlamadığı için prosedürel kemik dönüşleri mutlaka mevcut pre-mixer restore / post-mixer snapshot döngüsüne uymalıdır; aksi halde kemikler kareler içinde birikerek bozulur.
2. **Electron Ana Süreç Güncellemesi:** `electron/main.cjs` veya `electron/preload.cjs` düzenlendiğinde açık olan Electron penceresi `Jingle Souls.command` içindeki `--reload` ile ana süreci yenilemez; yeni IPC/preload kodunun yüklenmesi için uygulamanın `Cmd+Q` ile kapatılıp yeniden açılması gerekir.
3. **Developer Toolbox `onlyKeys` Kapsamı & `localStorage` Önceliği:** `developerToolbox.js` içindeki `applyLiveMathToGame(state, onlyKeys)` artık yalnızca değişen alt sistem anahtarlarını uygular (müzik sesini sıfırlamamak için). Yeni bir ayar eklerken hem `onlyKeys` listesine hem de ESC Ayarlar menüsüyle paylaşıyorsa `main.js` → `syncExternalSettings()` akışına ekleyin. Ayrıca tarayıcı `localStorage` anahtarı `gamejam_dev_toolbox_defaults_v5` mevcutsa `DEFAULT_MATH` değerlerini ezer.
4. **Hit-Stop (`dt` vs `rawDt`):** `main.js` içindeki `triggerHitStop()` simülasyon `dt`'sini geçici yavaşlatır. Oyuncunun refleks hissini etkileyen tüm yeni mekanikler (parry, input buffer, kamera, anlık poz geçişi) `rawDt` ile çalışmalıdır.
5. **Overlay CSS & SVG Güvenliği:** `index.html` içine yeni inline `<svg>` eklenirken mutlaka hem CSS hem explicit boyut sınırı verilmelidir; ayrıca gizli menü alt elemanlarının canvas tıklamasını çalmaması için `pointer-events: auto` kuralları `.menu-overlay.is-visible` kapsamı altında tutulmalıdır.
6. **Oturum Günlükleri Dizini Notu:** `/Users/alperbaris/Desktop/CODE/LOG` bir klasör değil, `/Users/alperbaris/Desktop/CODE/DEVLOG/LOG.command` dosyasına işaret eden bir macOS Alias'ıdır. Bu projenin tüm geçmiş ve yeni oturum günlüklerinin gerçek konumu `/Users/alperbaris/Desktop/CODE/DEVLOG/GameJam/` dizinidir.
