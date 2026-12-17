# Adds topic channels (sports, finance, stocks, tech, health, DIY, entertainment) for every country,
# plus hospitals for the local markets. Run once: python3 scripts/topic-channels.py
# Entries: [name, website, YouTube handle ('' = let the collector find it), topics]
import json, pathlib
P = pathlib.Path(__file__).resolve().parent.parent / 'outlets.json'
cfg = json.loads(P.read_text())

ADD = {
 'US': [
  ['NFL', 'nfl.com', 'NFL', 'sports'], ['NBA', 'nba.com', 'NBA', 'sports'], ['MLB', 'mlb.com', 'MLB', 'sports'], ['NHL', 'nhl.com', 'NHL', 'sports'],
  ['FOX Sports', 'foxsports.com', 'FOXSports', 'sports'], ['NBC Sports', 'nbcsports.com', 'NBCSports', 'sports'], ['Bleacher Report', 'bleacherreport.com', 'BleacherReport', 'sports'], ['House of Highlights', 'houseofhighlights.com', 'HouseofHighlights', 'sports'],
  ['Schwab Network', 'schwabnetwork.com', 'SchwabNetwork', 'stocks'], ['The Wall Street Journal', 'wsj.com', 'wsj', 'finance'], ['Bloomberg Originals', 'bloomberg.com/originals', 'business', 'finance'],
  ['TechCrunch', 'techcrunch.com', 'TechCrunch', 'tech'], ['Marques Brownlee', 'mkbhd.com', 'mkbhd', 'tech'], ['WIRED', 'wired.com', 'WIRED', 'tech'], ['Two Minute Papers', 'twominutepapers.com', 'TwoMinutePapers', 'tech'],
  ['OpenAI', 'openai.com', 'OpenAI', 'tech'], ['Google DeepMind', 'deepmind.google', 'googledeepmind', 'tech'], ['NVIDIA', 'nvidia.com', 'NVIDIA', 'tech'], ['Bloomberg Technology', 'bloomberg.com/technology', 'BloombergTechnology', 'tech'],
  ['Cleveland Clinic', 'clevelandclinic.org', 'ClevelandClinic', 'health'], ['Johns Hopkins Medicine', 'hopkinsmedicine.org', 'JohnsHopkinsMedicine', 'health'], ['Mass General Brigham', 'massgeneralbrigham.org', 'MassGeneralBrigham', 'health'],
  ['Stanford Medicine', 'med.stanford.edu', 'StanfordMedicine', 'health'], ['CDC', 'cdc.gov', 'CDCStreamingHealth', 'health'], ['MD Anderson Cancer Center', 'mdanderson.org', 'MDAndersonCancerCenter', 'health'],
  ['Home RenoVision DIY', 'homerenovision.com', 'HomeRenoVisionDIY', 'diy'], ['The Home Depot', 'homedepot.com', 'homedepot', 'diy'], ["Lowe's Home Improvement", 'lowes.com', 'loweshomeimprovement', 'diy'],
  ['ChrisFix', 'chrisfix.com', 'ChrisFix', 'diy'], ['5-Minute Crafts', '5-minute-crafts.com', '5MinuteCraftsYouTube', 'diy'], ['Howcast', 'howcast.com', 'Howcast', 'diy'], ['Bon Appétit', 'bonappetit.com', 'BonAppetit', 'diy'],
  ['Netflix', 'netflix.com', 'Netflix', 'entertainment'], ['Vevo', 'vevo.com', 'Vevo', 'entertainment'], ['Warner Bros. Pictures', 'warnerbros.com', 'WarnerBrosPictures', 'entertainment'], ['Universal Pictures', 'universalpictures.com', 'UniversalPictures', 'entertainment'],
  ['Saturday Night Live', 'nbc.com/saturday-night-live', 'SaturdayNightLive', 'entertainment'], ['The Tonight Show Starring Jimmy Fallon', 'tonightshow.com', 'FallonTonight', 'entertainment'], ['Genius', 'genius.com', 'Genius', 'entertainment'], ['Recording Academy / GRAMMYs', 'grammy.com', 'recordingacademy', 'entertainment'],
 ],
 'CN': [
  ['Caixin Global', 'caixinglobal.com', 'CaixinGlobal', 'finance'], ['Yicai Global', 'yicaiglobal.com', 'YicaiGlobal', 'stocks finance'], ['SCMP Business', 'scmp.com/business', '', 'finance'],
  ['TechNode', 'technode.com', 'TechNode', 'tech'], ['Pandaily', 'pandaily.com', 'Pandaily', 'tech'], ['Huawei', 'huawei.com', 'Huawei', 'tech'], ['Xiaomi', 'mi.com', 'Xiaomi', 'tech'],
  ['iQIYI', 'iqiyi.com', 'iQIYI', 'entertainment'], ['WeTV', 'wetv.vip', 'WeTVofficial', 'entertainment'], ['Youku', 'youku.com', '', 'entertainment'],
  ['Li Ziqi', 'liziqi.com', 'cnliziqi', 'diy'], ['Dianxi Xiaoge', 'dianxixiaoge.com', 'DianxiXiaoge', 'diy'],
  ['CCTV Sports', 'sports.cctv.com', '', 'sports'],
 ],
 'DE': [
  ['DER AKTIONÄR TV', 'deraktionaer.tv', 'deraktionaertv', 'stocks'], ['Börse Frankfurt', 'boerse-frankfurt.de', '', 'stocks'], ['finanzen.net', 'finanzen.net', '', 'stocks finance'],
  ['Bundesliga', 'bundesliga.com', 'bundesliga', 'sports'], ['DAZN Deutschland', 'dazn.com/de-DE', '', 'sports'],
  ['heise online', 'heise.de', 'heiseonline', 'tech'], ['COMPUTER BILD', 'computerbild.de', 'COMPUTERBILD', 'tech'],
  ['Charité', 'charite.de', '', 'health'], ['NDR Visite', 'ndr.de/visite', '', 'health'],
  ['Netflix Deutschland', 'netflix.com/de', '', 'entertainment'], ['ProSieben', 'prosieben.de', 'ProSieben', 'entertainment'], ['Universal Music Deutschland', 'universal-music.de', '', 'entertainment'],
  ['OBI', 'obi.de', '', 'diy'], ['HORNBACH', 'hornbach.de', 'HORNBACH', 'diy'], ['Chefkoch', 'chefkoch.de', '', 'diy'], ['toom Baumarkt', 'toom.de', '', 'diy'],
 ],
 'JP': [
  ['日経電子版 Nikkei', 'nikkei.com', 'nikkei', 'stocks finance'], ['Bloomberg Japan', 'bloomberg.co.jp', '', 'finance'],
  ['パ・リーグTV', 'pacificleague.jp', 'PacificLeagueTV', 'sports'], ['Jリーグ', 'jleague.jp', '', 'sports'], ['NHKスポーツ', 'nhk.or.jp/sports', '', 'sports'],
  ['Impress Watch', 'watch.impress.co.jp', '', 'tech'], ['ギズモード・ジャパン', 'gizmodo.jp', '', 'tech'],
  ['国立がん研究センター', 'ncc.go.jp', '', 'health'], ['NHK健康', 'nhk.or.jp/kenko', '', 'health'],
  ['Netflix Japan', 'netflix.com/jp', '', 'entertainment'], ['THE FIRST TAKE', 'thefirsttake.jp', 'The_FirstTake', 'entertainment'], ['東宝MOVIEチャンネル', 'toho.co.jp', '', 'entertainment'],
  ['カインズ CAINZ', 'cainz.com', '', 'diy'],
 ],
 'GB': [
  ['The Economist', 'economist.com', 'TheEconomist', 'finance'], ['Interactive Investor', 'ii.co.uk', '', 'stocks'], ['AJ Bell', 'ajbell.co.uk', '', 'stocks'], ['Hargreaves Lansdown', 'hl.co.uk', '', 'stocks'],
  ['Premier League', 'premierleague.com', 'premierleague', 'sports'], ['TNT Sports', 'tntsports.co.uk', 'tntsports', 'sports'],
  ['Mrwhosetheboss', 'mrwhosetheboss.com', 'Mrwhosetheboss', 'tech'], ['BBC Click', 'bbc.co.uk/click', '', 'tech'],
  ['NHS', 'nhs.uk', '', 'health'], ['Great Ormond Street Hospital', 'gosh.nhs.uk', '', 'health'], ["Guy's and St Thomas'", 'guysandstthomas.nhs.uk', '', 'health'],
  ['Netflix UK & Ireland', 'netflix.com/gb', '', 'entertainment'], ['The Graham Norton Show', 'bbc.co.uk/programmes/b006zxgy', '', 'entertainment'], ['BRIT Awards', 'brits.co.uk', '', 'entertainment'],
  ['B&Q', 'diy.com', '', 'diy'], ['Screwfix', 'screwfix.com', '', 'diy'], ['Jamie Oliver', 'jamieoliver.com', 'JamieOliver', 'diy'],
 ],
 'IN': [
  ['BCCI', 'bcci.tv', '', 'sports'], ['Sports Tak', 'sportstak.com', '', 'sports'],
  ['Trakin Tech', 'trakintech.com', 'TrakinTech', 'tech'], ['Beebom', 'beebom.com', 'Beebom', 'tech'],
  ['Apollo Hospitals', 'apollohospitals.com', '', 'health'], ['Medanta', 'medanta.org', '', 'health'], ['Max Healthcare', 'maxhealthcare.in', '', 'health'],
  ['Zee Music Company', 'zeemusiccompany.com', 'zeemusiccompany', 'entertainment'], ['Netflix India', 'netflix.com/in', '', 'entertainment'], ['Sony Music India', 'sonymusic.co.in', 'sonymusicindia', 'entertainment'],
  ["Kabita's Kitchen", 'kabitaskitchen.com', 'KabitasKitchen', 'diy'], ['Your Food Lab', 'yourfoodlab.com', '', 'diy'],
 ],
 'FR': [
  ['Zone Bourse', 'zonebourse.com', '', 'stocks'], ['Boursorama', 'boursorama.com', '', 'stocks'],
  ['Ligue 1', 'ligue1.com', '', 'sports'], ['CANAL+ Sport', 'canalplus.com/sport', '', 'sports'],
  ['Numerama', 'numerama.com', '', 'tech'], ['Micode', 'micode.fr', 'Micode', 'tech'],
  ['AP-HP', 'aphp.fr', '', 'health'], ['Allô Docteurs', 'allodocteurs.fr', '', 'health'],
  ['Netflix France', 'netflix.com/fr', '', 'entertainment'], ['AlloCiné', 'allocine.fr', '', 'entertainment'], ['NRJ', 'nrj.fr', '', 'entertainment'],
  ['Leroy Merlin France', 'leroymerlin.fr', '', 'diy'], ['Castorama', 'castorama.fr', '', 'diy'],
 ],
 'RU': [
  ['Т—Ж (Т-Банк Журнал)', 'journal.tinkoff.ru', '', 'finance'], ['БКС Мир инвестиций', 'bcs.ru', '', 'stocks'], ['Финам', 'finam.ru', '', 'stocks'],
  ['Sports.ru', 'sports.ru', '', 'sports'],
  ['Rozetked', 'rozetked.me', 'Rozetked', 'tech'], ['iXBT.com', 'ixbt.com', '', 'tech'],
  ['Доктор Комаровский', 'komarovskiy.net', '', 'health'],
  ['Кинопоиск', 'kinopoisk.ru', '', 'entertainment'], ['Comedy Club', 'comedyclub.ru', '', 'entertainment'],
  ['Гараж 54', 'garage54.ru', '', 'diy'], ['Сталик Ханкишиев', 'stalic.ru', '', 'diy'],
 ],
 'IT': [
  ['Milano Finanza', 'milanofinanza.it', '', 'stocks finance'], ['Borsa Italiana', 'borsaitaliana.it', '', 'stocks'],
  ['Lega Serie A', 'legaseriea.it', '', 'sports'],
  ['Andrea Galeazzi', 'andreagaleazzi.com', '', 'tech'],
  ['Humanitas', 'humanitas.it', '', 'health'], ['Ospedale Bambino Gesù', 'ospedalebambinogesu.it', '', 'health'],
  ['Netflix Italia', 'netflix.com/it', '', 'entertainment'], ['Radio Italia', 'radioitalia.it', '', 'entertainment'],
  ['Leroy Merlin Italia', 'leroymerlin.it', '', 'diy'], ['Fatto in casa da Benedetta', 'fattoincasadabenedetta.it', '', 'diy'],
 ],
 'BR': [
  ['Valor Econômico', 'valor.globo.com', '', 'finance'], ['Me Poupe!', 'mepoupe.com', '', 'finance'], ['Primo Rico', 'primorico.com.br', '', 'stocks'],
  ['CazéTV', 'cazetv.com.br', 'CazeTV', 'sports'], ['TNT Sports Brasil', 'tntsports.com.br', '', 'sports'],
  ['Canaltech', 'canaltech.com.br', '', 'tech'], ['Olhar Digital', 'olhardigital.com.br', '', 'tech'],
  ['Hospital Israelita Albert Einstein', 'einstein.br', '', 'health'], ['Hospital Sírio-Libanês', 'hospitalsiriolibanes.org.br', '', 'health'],
  ['Netflix Brasil', 'netflix.com/br', '', 'entertainment'], ['Globoplay', 'globoplay.globo.com', '', 'entertainment'], ['Som Livre', 'somlivre.com', '', 'entertainment'],
  ['Manual do Mundo', 'manualdomundo.com.br', 'manualdomundo', 'diy'], ['Leroy Merlin Brasil', 'leroymerlin.com.br', '', 'diy'],
 ],
 'CA': [
  ['Financial Post', 'financialpost.com', '', 'finance'],
  ['Unbox Therapy', 'unboxtherapy.com', 'unboxtherapy', 'tech'], ['Linus Tech Tips', 'linustechtips.com', 'LinusTechTips', 'tech'],
  ['SickKids', 'sickkids.ca', '', 'health'], ['University Health Network', 'uhn.ca', '', 'health'],
  ['CBC Music', 'cbc.ca/music', '', 'entertainment'], ['JUNO Awards', 'junoawards.ca', '', 'entertainment'],
  ['Canadian Tire', 'canadiantire.ca', '', 'diy'], ['The Home Depot Canada', 'homedepot.ca', '', 'diy'],
 ],
 'KR': [
  ['삼프로TV', '3protv.com', '', 'stocks'], ['매일경제', 'mk.co.kr', '', 'finance'],
  ['KBO', 'koreabaseball.com', '', 'sports'],
  ['UnderKG', 'underkg.co.kr', '', 'tech'], ['Samsung', 'samsung.com', 'Samsung', 'tech'],
  ['서울아산병원', 'amc.seoul.kr', '', 'health'], ['삼성서울병원', 'samsunghospital.com', '', 'health'], ['세브란스병원', 'sev.severance.healthcare', '', 'health'],
  ['Netflix Korea', 'netflix.com/kr', '', 'entertainment'], ['JTBC Entertainment', 'jtbc.co.kr', '', 'entertainment'],
 ],
 'MX': [
  ['El Financiero', 'elfinanciero.com.mx', '', 'stocks finance'],
  ['Liga MX', 'ligamx.net', '', 'sports'],
  ['Xataka México', 'xataka.com.mx', '', 'tech'], ['Tecnonauta', 'tecnonauta.com', '', 'tech'],
  ['IMSS', 'imss.gob.mx', '', 'health'],
  ['Netflix Latinoamérica', 'netflix.com/mx', '', 'entertainment'],
  ['Kiwilimón', 'kiwilimon.com', '', 'diy'], ['The Home Depot México', 'homedepot.com.mx', '', 'diy'],
 ],
 'AU': [
  ['ausbiz', 'ausbiz.com.au', '', 'stocks'],
  ['AFL', 'afl.com.au', '', 'sports'], ['NRL', 'nrl.com', '', 'sports'],
  ['CHOICE', 'choice.com.au', '', 'tech'],
  ["The Royal Children's Hospital", 'rch.org.au', '', 'health'], ['healthdirect', 'healthdirect.gov.au', '', 'health'],
  ['Netflix ANZ', 'netflix.com/au', '', 'entertainment'],
  ['Bunnings Warehouse', 'bunnings.com.au', '', 'diy'],
 ],
 'ES': [
  ['Cinco Días', 'cincodias.elpais.com', '', 'stocks finance'], ['Intereconomía', 'intereconomia.com', '', 'stocks'],
  ['LaLiga', 'laliga.com', 'LaLiga', 'sports'],
  ['Topes de Gama', 'topesdegama.com', '', 'tech'],
  ['Hospital Clínic Barcelona', 'clinicbarcelona.org', '', 'health'], ['Quirónsalud', 'quironsalud.com', '', 'health'],
  ['Netflix España', 'netflix.com/es', '', 'entertainment'], ['El Hormiguero', 'antena3.com/programas/el-hormiguero', '', 'entertainment'],
  ['Leroy Merlin España', 'leroymerlin.es', '', 'diy'], ['Karlos Arguiñano', 'hogarmania.com', '', 'diy'],
 ],
 'TR': [
  ['TRT Spor', 'trtspor.com.tr', '', 'sports'],
  ['ShiftDelete.Net', 'shiftdelete.net', '', 'tech'],
  ['Acıbadem', 'acibadem.com.tr', '', 'health'],
  ['TRT 1', 'trt1.com.tr', '', 'entertainment'], ['Netflix Türkiye', 'netflix.com/tr', '', 'entertainment'],
  ["Refika'nın Mutfağı", 'refika.com', '', 'diy'], ['Koçtaş', 'koctas.com.tr', '', 'diy'],
 ],
 'ID': [
  ['IDX Channel', 'idxchannel.com', '', 'stocks'],
  ['Jagat Review', 'jagatreview.com', '', 'tech'],
  ['Siloam Hospitals', 'siloamhospitals.com', '', 'health'], ['Kementerian Kesehatan RI', 'kemkes.go.id', '', 'health'],
  ['Netflix Indonesia', 'netflix.com/id', '', 'entertainment'],
  ['Devina Hermawan', 'devinahermawan.com', '', 'diy'],
 ],
 'NL': [
  ['BNR Nieuwsradio', 'bnr.nl', '', 'finance'],
  ['Ziggo Sport', 'ziggosport.nl', '', 'sports'],
  ['Erasmus MC', 'erasmusmc.nl', '', 'health'], ['UMC Utrecht', 'umcutrecht.nl', '', 'health'],
  ['Netflix Nederland', 'netflix.com/nl', '', 'entertainment'],
  ['Praxis', 'praxis.nl', '', 'diy'], ['Allerhande', 'ah.nl/allerhande', '', 'diy'],
 ],
 'SA': [
  ['Argaam', 'argaam.com', '', 'stocks finance'],
  ['Saudi Pro League', 'spl.com.sa', '', 'sports'],
  ['King Faisal Specialist Hospital', 'kfshrc.edu.sa', '', 'health'],
  ['MBC', 'mbc.net', '', 'entertainment'], ['Shahid', 'shahid.mbc.net', '', 'entertainment'],
 ],
 'CH': [
  ['cash.ch', 'cash.ch', '', 'stocks finance'],
  ['SRF Sport', 'srf.ch/sport', '', 'sports'],
  ['Digitec Galaxus', 'galaxus.ch', '', 'tech'],
  ['Universitätsspital Zürich', 'usz.ch', '', 'health'],
  ['Betty Bossi', 'bettybossi.ch', '', 'diy'],
 ],
 'IE': [
  ['The 42', 'the42.ie', '', 'sports'],
  ['HSE Ireland', 'hse.ie', '', 'health'],
  ['The Late Late Show', 'rte.ie/entertainment/latelateshow', '', 'entertainment'],
  ['Woodie\'s', 'woodies.ie', '', 'diy'],
 ],
 'ZA': [
  ['CNBC Africa', 'cnbcafrica.com', '', 'stocks finance'], ['Business Day TV', 'businessday.co.za', '', 'finance'],
  ['MyBroadband', 'mybroadband.co.za', '', 'tech'], ['TechCentral', 'techcentral.co.za', '', 'tech'],
  ['Netcare', 'netcare.co.za', '', 'health'],
  ['Showmax', 'showmax.com', '', 'entertainment'],
  ['Builders Warehouse', 'builders.co.za', '', 'diy'],
 ],
 'NG': [
  ['BusinessDay Nigeria', 'businessday.ng', '', 'finance'],
  ['TechCabal', 'techcabal.com', '', 'tech'], ['Techpoint Africa', 'techpoint.africa', '', 'tech'],
  ['NCDC', 'ncdc.gov.ng', '', 'health'],
  ['Netflix Naija', 'netflix.com/ng', '', 'entertainment'],
  ['Sisi Yemmie', 'sisiyemmie.com', '', 'diy'],
 ],
 'PH': [
  ['BusinessWorld', 'bworldonline.com', '', 'finance'],
  ['PBA', 'pba.ph', '', 'sports'],
  ["St. Luke's Medical Center", 'stlukes.com.ph', '', 'health'], ['Department of Health', 'doh.gov.ph', '', 'health'],
  ['GMA Network', 'gmanetwork.com', 'gmanetwork', 'entertainment'], ['Netflix Philippines', 'netflix.com/ph', '', 'entertainment'],
  ['Panlasang Pinoy', 'panlasangpinoy.com', '', 'diy'],
 ],
 'UA': [
  ['Forbes Ukraine', 'forbes.ua', '', 'finance'], ['Мінфін', 'minfin.com.ua', '', 'stocks'],
  ['Setanta Sports Ukraine', 'setantasports.com/uk', '', 'sports'],
  ['ITC.ua', 'itc.ua', '', 'tech'],
  ['Доктор Комаровський', 'komarovskiy.net/ua', '', 'health'],
  ['Квартал 95', 'kvartal95.com', '', 'entertainment'],
 ],
 'IL': [
  ['Globes', 'globes.co.il', '', 'stocks finance'], ['TheMarker', 'themarker.com', '', 'finance'],
  ['Sport5', 'sport5.co.il', '', 'sports'], ['ONE', 'one.co.il', '', 'sports'],
  ['Geektime', 'geektime.co.il', '', 'tech'],
  ['Sheba Medical Center', 'shebaonline.org', '', 'health'], ['Hadassah Medical Center', 'hadassah.org.il', '', 'health'],
  ['Keshet 12', 'mako.co.il', '', 'entertainment'],
 ],
 'IR': [
  ['Varzesh3', 'varzesh3.com', '', 'sports'],
  ['Zoomit', 'zoomit.ir', '', 'tech'],
  ['Radio Javan', 'radiojavan.com', '', 'entertainment'], ['Manoto', 'manototv.com', '', 'entertainment'],
 ],
 'VE': [
  ['Banca y Negocios', 'bancaynegocios.com', '', 'finance'],
  ['Meridiano', 'meridiano.net', '', 'sports'],
  ['Venevisión', 'venevision.com', '', 'entertainment'],
 ],
 'CO': [
  ['Valora Analitik', 'valoraanalitik.com', '', 'stocks finance'], ['La República', 'larepublica.co', '', 'finance'],
  ['Win Sports', 'winsports.co', '', 'sports'],
  ['ENTER.CO', 'enter.co', '', 'tech'],
  ['Fundación Santa Fe de Bogotá', 'fsfb.org.co', '', 'health'],
  ['Caracol Televisión', 'caracoltv.com', '', 'entertainment'],
 ],
}

# Hospitals with YouTube channels, for the local pages (by city; the state's list covers its other cities)
HOSPITALS = {
 ('New York', 'NY'): [['NewYork-Presbyterian', 'nyp.org', 'NewYorkPresbyterian'], ['Mount Sinai', 'mountsinai.org', 'MountSinaiNYC'], ['NYU Langone Health', 'nyulangone.org', 'NYULangone']],
 ('Los Angeles', 'CA'): [['Cedars-Sinai', 'cedars-sinai.org', 'CedarsSinai'], ['UCLA Health', 'uclahealth.org', 'UCLAHealth']],
 ('San Francisco', 'CA'): [['UCSF Health', 'ucsfhealth.org', 'UCSFHealth'], ['Stanford Medicine', 'med.stanford.edu', 'StanfordMedicine']],
 ('Chicago', 'IL'): [['Northwestern Medicine', 'nm.org', 'NorthwesternMedicine'], ['Rush University Medical Center', 'rush.edu', '']],
 ('Houston', 'TX'): [['Houston Methodist', 'houstonmethodist.org', 'HoustonMethodist'], ['MD Anderson Cancer Center', 'mdanderson.org', 'MDAndersonCancerCenter']],
 ('Dallas', 'TX'): [['UT Southwestern Medical Center', 'utsouthwestern.edu', '']],
 ('Boston', 'MA'): [['Mass General Brigham', 'massgeneralbrigham.org', 'MassGeneralBrigham'], ["Boston Children's Hospital", 'childrenshospital.org', '']],
 ('Philadelphia', 'PA'): [['Penn Medicine', 'pennmedicine.org', 'PennMedicine'], ["Children's Hospital of Philadelphia", 'chop.edu', '']],
 ('Pittsburgh', 'PA'): [['UPMC', 'upmc.com', 'UPMC']],
 ('Cleveland', 'OH'): [['Cleveland Clinic', 'clevelandclinic.org', 'ClevelandClinic']],
 ('Columbus', 'OH'): [['Ohio State Wexner Medical Center', 'wexnermedical.osu.edu', '']],
 ('Baltimore', 'MD'): [['Johns Hopkins Medicine', 'hopkinsmedicine.org', 'JohnsHopkinsMedicine']],
 ('Minneapolis', 'MN'): [['Mayo Clinic', 'mayoclinic.org', 'mayoclinic']],
 ('Raleigh', 'NC'): [['Duke Health', 'dukehealth.org', 'DukeHealth']],
 ('Charlotte', 'NC'): [['Atrium Health', 'atriumhealth.org', '']],
 ('Detroit', 'MI'): [['Henry Ford Health', 'henryford.com', 'HenryFordHealth'], ['Michigan Medicine', 'michiganmedicine.org', 'MichiganMedicine']],
 ('Atlanta', 'GA'): [['Emory Healthcare', 'emoryhealthcare.org', '']],
 ('Nashville', 'TN'): [['Vanderbilt University Medical Center', 'vumc.org', '']],
 ('Seattle', 'WA'): [['UW Medicine', 'uwmedicine.org', 'UWMedicine']],
 ('Denver', 'CO'): [['UCHealth', 'uchealth.org', '']],
 ('Phoenix', 'AZ'): [['Banner Health', 'bannerhealth.com', 'BannerHealth']],
 ('Salt Lake City', 'UT'): [['Intermountain Health', 'intermountainhealthcare.org', '']],
 ('Miami', 'FL'): [['Jackson Health System', 'jacksonhealth.org', ''], ['Baptist Health South Florida', 'baptisthealth.net', '']],
 ('Orlando', 'FL'): [['AdventHealth', 'adventhealth.com', 'AdventHealth']],
 ('St. Louis', 'MO'): [['BJC HealthCare', 'bjc.org', '']],
 ('New Orleans', 'LA'): [['Ochsner Health', 'ochsner.org', '']],
 ('Washington', 'DC'): [['MedStar Health', 'medstarhealth.org', ''], ["Children's National Hospital", 'childrensnational.org', '']],
 ('Indianapolis', 'IN'): [['IU Health', 'iuhealth.org', '']],
 ('Milwaukee', 'WI'): [['Froedtert & Medical College of Wisconsin', 'froedtert.com', '']],
 ('Sacramento', 'CA'): [['UC Davis Health', 'health.ucdavis.edu', '']],
 ('San Diego', 'CA'): [['UC San Diego Health', 'health.ucsd.edu', '']],
 ('Portland', 'OR'): [['OHSU', 'ohsu.edu', '']],
 ('San Antonio', 'TX'): [['University Health', 'universityhealth.com', '']],
 ('Austin', 'TX'): [["Dell Children's", 'dellchildrens.net', '']],
 ('Louisville', 'KY'): [['Norton Healthcare', 'nortonhealthcare.com', '']],
 ('Kansas City', 'MO'): [['The University of Kansas Health System', 'kansashealthsystem.com', '']],
 ('Omaha', 'NE'): [['Nebraska Medicine', 'nebraskamed.com', '']],
 ('Las Vegas', 'NV'): [['UMC Southern Nevada', 'umcsn.com', '']],
 ('Birmingham', 'AL'): [['UAB Medicine', 'uabmedicine.org', '']],
 ('Memphis', 'TN'): [["St. Jude Children's Research Hospital", 'stjude.org', 'stjude']],
 ('Tampa', 'FL'): [['Moffitt Cancer Center', 'moffitt.org', '']],
 ('Honolulu', 'HI'): [["The Queen's Health System", 'queens.org', '']],
}

def add_country(code, items):
    c = cfg['countries'][code]
    have = {x[0].lower() for x in c.get('topical', [])}
    c.setdefault('topical', [])
    n = 0
    for name, dom, handle, topics in items:
        if name.lower() in have: continue
        c['topical'].append([name, dom, handle, topics]); have.add(name.lower()); n += 1
    return n

total = sum(add_country(k, v) for k, v in ADD.items())
h = 0
for m in cfg['local']:
    hs = HOSPITALS.get((m['city'], m['state']))
    if not hs:   # another city in the same state: its state's hospitals
        hs = next((v for (city, st), v in HOSPITALS.items() if st == m['state']), None)
    if hs:
        m['topical'] = [[n, d, hd, 'health'] for n, d, hd in hs]; h += len(hs)
P.write_text(json.dumps(cfg, ensure_ascii=False, indent=1))
print('added', total, 'topic channels;', h, 'local hospital entries')
