/**
 * 台灣油電／電動車碳排比較器 — 官方排放係數與台灣熱門車款資料庫
 * 資料來源：經濟部能源署車輛油耗指南、台電電力排碳係數 (2026 基準)、環境部溫室氣體排放係數、IEA/ICCT 電池生命周期研究
 */

window.TW_CARBON_DATA = {
  constants: {
    gridFactor2026: 0.467,       // kg CO2e / kWh (台灣 2026 電力排碳係數基準)
    gasolineFactor: 2.263,       // kg CO2e / L   (車用汽油燃燒排碳係數)
    treeAbsorptionPerYear: 12.0, // kg CO2e / 棵·年 (台灣常見成年喬木平均年固碳量)
    chargingLossFactor: 1.08,    // 交流/直流充電轉換耗損修正 (約 8% 充電線損與轉換損耗，讓實際購電與排碳更真實)
    baseVehicleBodyCarbon: 5500, // kg CO2e (不含動力電池之車體鋼鋁結構製造共同基準碳排)
    touOffPeakRate: 2.2,         // 台電電動車專用時間電價：離峰參考 (NT$/kWh)
    touPeakBlendedRate: 7.4      // 台電電動車專用時間電價：尖峰／半尖峰參考 (NT$/kWh)
  },

  modifiers: {
    summerAc: {
      id: 'summerAc',
      label: '夏季冷氣高負載',
      labelEn: 'Summer A/C Load',
      desc: '台灣夏季高溫冷氣全開（油車 +14%、油電 +11%、純電 +16%）',
      descEn: 'Taiwan summer A/C load (ICE +14%, HEV +11%, BEV +16%)',
      ice: 0.14,
      hev: 0.11,
      bev: 0.16
    },
    mountain: {
      id: 'mountain',
      label: '山區爬坡路段',
      labelEn: 'Mountain Grades',
      desc: '長上坡重負荷＋下坡動能回收差異（油車 +16%、油電 +10%、純電 +9%）',
      descEn: 'Hill climb + downhill regen contrast (ICE +16%, HEV +10%, BEV +9%)',
      ice: 0.16,
      hev: 0.10,
      bev: 0.09
    },
    fullLoad: {
      id: 'fullLoad',
      label: '滿載 4–5 人',
      labelEn: 'Full Load (4–5 ppl)',
      desc: '全家出遊與行李負重（油車 +9%、油電 +7%、純電 +6%）',
      descEn: 'Full family + luggage weight (ICE +9%, HEV +7%, BEV +6%)',
      ice: 0.09,
      hev: 0.07,
      bev: 0.06
    }
  },

  scenarios: {
    urban_low: {
      id: 'urban_low',
      name: '都會低里程通勤',
      nameEn: 'Urban Low-Mileage Commute',
      annualKm: 8000,
      years: 8,
      cityRatio: 80,
      gasPrice: 29.5,
      homeElecPrice: 3.5,
      fastElecPrice: 9.0,
      homeChargeRatio: 70
    },
    highway_commute: {
      id: 'highway_commute',
      name: '國道高速通勤',
      nameEn: 'Freeway Highway Commute',
      annualKm: 18000,
      years: 8,
      cityRatio: 25,
      gasPrice: 29.5,
      homeElecPrice: 3.5,
      fastElecPrice: 9.0,
      homeChargeRatio: 75
    },
    high_mileage: {
      id: 'high_mileage',
      name: '高里程用車族',
      nameEn: 'High-Mileage Driver',
      annualKm: 32000,
      years: 10,
      cityRatio: 45,
      gasPrice: 29.5,
      homeElecPrice: 3.2,
      fastElecPrice: 8.8,
      homeChargeRatio: 80
    }
  },

  vehicles: [
    // 純油基準車 (ICE)
    {
      id: 'cc_gas',
      category: 'ice',
      badge: '純油基準 ICE',
      badgeEn: 'ICE Baseline',
      name: 'Toyota Corolla Cross 1.8 汽油',
      nameEn: 'Toyota Corolla Cross 1.8 Gas',
      archName: '傳統自然進氣內燃機 + CVT',
      archNameEn: 'Naturally Aspirated ICE + CVT',
      cityEff: 11.8,   // km/L
      hwyEff: 17.2,    // km/L
      effUnit: 'km/L',
      batteryKwh: 0,
      priceWan: '79.9–87.9 萬',
      priceEn: 'NT$799k–879k',
      priceNtd: 839000,
      annualTaxNtd: 11920,
      annualMaintNtd: 12500,
      residualRate8Yr: 0.44,
      bodyStyle: 'crossover',
      brand: 'Toyota',
      image: 'assets/cars/cc_gas.jpg',
      highlight: '台灣銷冠純油基準；都會紅綠燈怠速耗油明顯。',
      highlightEn: 'Taiwan’s top-selling ICE benchmark; heavy city stop-and-go fuel loss.'
    },
    {
      id: 'crv_gas',
      category: 'ice',
      badge: '純油休旅 ICE',
      badgeEn: 'Turbo ICE SUV',
      name: 'Honda CR-V 1.5 VTi-S 渦輪汽油',
      nameEn: 'Honda CR-V 1.5 VTi-S Turbo Gas',
      archName: '1.5L 渦輪增壓內燃機 + CVT',
      archNameEn: '1.5L Turbocharged ICE + CVT',
      cityEff: 11.3,   // km/L
      hwyEff: 16.9,    // km/L
      effUnit: 'km/L',
      batteryKwh: 0,
      priceWan: '105.9–117.9 萬',
      priceEn: 'NT$1.059M–1.179M',
      priceNtd: 1089000,
      annualTaxNtd: 11920,
      annualMaintNtd: 13800,
      residualRate8Yr: 0.43,
      bodyStyle: 'suv',
      brand: 'Honda',
      image: 'assets/cars/crv_gas.jpg',
      highlight: '中型渦輪休旅代表；高速穩定但市區車重耗油高。',
      highlightEn: 'Mid-size turbo family SUV; steady on freeways, thirsty in city traffic.'
    },

    // 油電混合車 (HEV)
    {
      id: 'cc_hybrid',
      category: 'hev',
      badge: '第 5 代油電 THS',
      badgeEn: '5th-Gen THS Hybrid',
      name: 'Toyota Corolla Cross 1.8 Hybrid',
      nameEn: 'Toyota Corolla Cross 1.8 Hybrid',
      archName: '第 5 代 THS 平行軸減速齒＋PSD 功率分流＋鋰電池',
      archNameEn: '5th-Gen THS Parallel Reduction Gear + PSD + Li-ion',
      cityEff: 23.5,   // km/L
      hwyEff: 19.5,    // km/L
      effUnit: 'km/L',
      batteryKwh: 0.91,
      priceWan: '83.5–98.5 萬',
      priceEn: 'NT$835k–985k',
      priceNtd: 899000,
      annualTaxNtd: 11920,
      annualMaintNtd: 10800,
      residualRate8Yr: 0.49,
      bodyStyle: 'crossover',
      brand: 'Toyota',
      image: 'assets/cars/cc_hybrid.jpg',
      highlight: '平行軸 MG2 減損 25%＋0.91 kWh 輕量鋰電，碳債僅 0.07 噸。',
      highlightEn: 'Parallel-shaft MG2 (-25% gear loss) & 0.91 kWh Li-ion pack (just 0.07t debt).'
    },
    {
      id: 'civic_ehev',
      category: 'hev',
      badge: '電驅直連油電 e:HEV',
      badgeEn: 'Series-First e:HEV',
      name: 'Honda Civic / CR-V e:HEV',
      nameEn: 'Honda Civic / CR-V e:HEV',
      archName: 'e:HEV (i-MMD) 雙馬達串聯為主＋高速直連離合器',
      archNameEn: 'e:HEV Dual-Motor Series + Highway Lock-Up Clutch',
      cityEff: 26.2,   // km/L (Civic 27.2 / CR-V ~21，取代表性高效率轎旅設定)
      hwyEff: 21.4,    // km/L
      effUnit: 'km/L',
      batteryKwh: 1.05,
      priceWan: '127.9–139.9 萬',
      priceEn: 'NT$1.279M–1.399M',
      priceNtd: 1329000,
      annualTaxNtd: 17410,
      annualMaintNtd: 11200,
      residualRate8Yr: 0.45,
      bodyStyle: 'sedan',
      brand: 'Honda',
      image: 'assets/cars/civic_ehev.jpg',
      highlight: '市區 135 kW 純電驅動、高速鎖定離合器直連，市區高速雙優。',
      highlightEn: '135 kW electric drive in city; direct lock-up clutch on highways.'
    },
    {
      id: 'kicks_epower',
      category: 'hev',
      badge: '串聯式油電 e-POWER',
      badgeEn: 'Pure Series e-POWER',
      name: 'Nissan Kicks e-POWER',
      nameEn: 'Nissan Kicks e-POWER',
      archName: '100% 純馬達驅動（引擎僅發電、無機械連接車輪）',
      archNameEn: '100% Electric Motor Drive (Engine Generates Only)',
      cityEff: 24.4,   // km/L
      hwyEff: 19.0,    // km/L
      effUnit: 'km/L',
      batteryKwh: 2.06,
      priceWan: '104.9 萬',
      priceEn: 'NT$1.049M',
      priceNtd: 1049000,
      annualTaxNtd: 8640,
      annualMaintNtd: 10500,
      residualRate8Yr: 0.40,
      bodyStyle: 'compact-suv',
      brand: 'Nissan',
      image: 'assets/cars/kicks_epower.jpg',
      highlight: '100% 馬達直驅＋1.2L 低稅金；市區靜謐，高速多一次發電損耗。',
      highlightEn: '100% motor drive with low 1.2L tax; ultra-quiet in city traffic.'
    },

    // 純電動車 (BEV)
    {
      id: 'model_y',
      category: 'bev',
      badge: '純電標竿 BEV',
      badgeEn: 'BEV Benchmark',
      name: 'Tesla Model Y RWD',
      nameEn: 'Tesla Model Y RWD',
      archName: '高效率永磁同步馬達 + LFP 磷酸鐵鋰電池',
      archNameEn: 'High-Efficiency PMSM + LFP Battery Pack',
      cityEff: 7.1,    // km/kWh
      hwyEff: 5.9,     // km/kWh
      effUnit: 'km/kWh',
      batteryKwh: 60.0,
      priceWan: '173.4 萬',
      priceEn: 'NT$1.734M',
      priceNtd: 1734900,
      annualTaxNtd: 0,
      annualMaintNtd: 5800,
      residualRate8Yr: 0.39,
      bodyStyle: 'fastback',
      brand: 'Tesla',
      image: 'assets/cars/model_y.jpg',
      highlight: '電耗領先、零稅金低保養；60 kWh 電池需高里程攤平碳債。',
      highlightEn: 'Top EV efficiency & zero fuel tax; 60 kWh pack pays off with higher mileage.'
    },
    {
      id: 'luxgen_n7',
      category: 'bev',
      badge: '國產純電 BEV',
      badgeEn: 'Local BEV SUV',
      name: 'Luxgen n7 5人純粹版',
      nameEn: 'Luxgen n7 5-Seat Pure',
      archName: '國產純電休旅平台 + 57.7 kWh LFP 電池',
      archNameEn: 'Domestic EV SUV Platform + 57.7 kWh LFP Pack',
      cityEff: 6.7,    // km/kWh
      hwyEff: 5.4,     // km/kWh
      effUnit: 'km/kWh',
      batteryKwh: 57.7,
      priceWan: '99.9–109.9 萬',
      priceEn: 'NT$999k–1.099M',
      priceNtd: 1099000,
      annualTaxNtd: 0,
      annualMaintNtd: 6200,
      residualRate8Yr: 0.35,
      bodyStyle: 'ev-suv',
      brand: 'Luxgen',
      image: 'assets/cars/luxgen_n7.jpg',
      highlight: '百萬級國產純電休旅，大幅縮短財務回本年數，適合家充族。',
      highlightEn: 'Sub-NT$1.1M local EV SUV with fast financial payback for home chargers.'
    }
  ],

  roadModes: {
    city: {
      label: '低速市區走停 (0–50 km/h)',
      labelEn: 'Low-Speed Urban Stop-and-Go (0–50 km/h)',
      series: {
        modeTag: 'EV 電池優先（低電量定速補電）',
        modeTagEn: 'EV Battery Priority (Steady-RPM Recharge)',
        effPct: 84,
        lossLabel: '逆變＋馬達轉換損耗 −16%（零引擎怠速）',
        lossLabelEn: 'Inverter + motor loss −16% (Zero idling)',
        steps: ['2.06 kWh 電池放電', 'PCU 逆變調度', '100% 馬達純電驅輪'],
        stepsEn: ['2.06 kWh Battery', 'PCU Inverter', '100% Motor Drive'],
        activeNodes: ['node-ser-batt', 'node-ser-pcu', 'node-ser-mot', 'node-ser-whl'],
        activeLines: ['svg-ser-batt-pcu', 'svg-ser-pcu-mot', 'svg-ser-mot-whl'],
        note: '優先由 2.06 kWh 電池供電馬達純電靜謐行駛；低電量時引擎於最佳熱效率轉速定速發電補電。',
        noteEn: 'The 2.06 kWh battery drives the motor silently; when SOC drops, the engine runs at peak thermal RPM solely to recharge.'
      },
      ths: {
        modeTag: 'EV 純電優先（高倍率鋰電 → 第2軸 MG2）',
        modeTagEn: 'EV Drive Priority (High-Rate Li-ion → Shaft-2 MG2)',
        effPct: 87,
        lossLabel: '平行軸減速齒損耗降 25%（損耗 −13%）',
        lossLabelEn: 'Parallel gear loss −25% (Total −13%)',
        steps: ['0.91 kWh 高倍率鋰電', '雙面水冷 PCU', '第 2 軸 MG2 純電起步'],
        stepsEn: ['0.91 kWh Li-ion', 'Dual-Cooled PCU', 'Shaft-2 MG2 EV Launch'],
        activeNodes: ['node-ths-batt', 'node-ths-pcu', 'node-ths-mg2', 'node-ths-whl'],
        activeLines: ['svg-ths-batt-pcu', 'svg-ths-pcu-mg2', 'svg-ths-mg2-whl'],
        note: '高倍率鋰電池與 V 型磁鐵 MG2 提升都會純電起步比例，紅綠燈熄火零怠速。',
        noteEn: 'High-rate Li-ion pack & V-magnet MG2 boost urban EV launch share with zero idling.'
      },
      ehev: {
        modeTag: 'EV 純電模式（離合器斷開）',
        modeTagEn: 'Pure EV Mode (Clutch Open)',
        effPct: 88,
        lossLabel: '離合器斷開免除引擎拖曳（損耗 −12%）',
        lossLabelEn: 'Clutch open avoids engine drag (−12% loss)',
        steps: ['1.05 kWh 電池放電', '135 kW 大馬達直驅', '市區 26.2 km/L'],
        stepsEn: ['1.05 kWh Battery', '135 kW Motor Drive', '26.2 km/L Urban'],
        clutchLocked: false,
        clutchText: '目前：斷開 OPEN',
        clutchTextEn: 'State: OPEN',
        activeNodes: ['node-ehev-batt', 'node-ehev-mot', 'node-ehev-whl'],
        activeLines: ['svg-ehev-batt-mot', 'svg-ehev-mot-whl'],
        note: '離合器完全斷開、引擎熄火，由 135 kW 馬達純電驅輪，避開低速高油耗區間。',
        noteEn: 'Lock-up clutch stays open with the engine off; the 135 kW motor handles stop-and-go smoothly.'
      },
      bev: {
        modeTag: '純電零怠速輸出',
        modeTagEn: 'Zero-Idle Pure Electric Output',
        effPct: 91,
        lossLabel: 'SiC 逆變＋單速齒僅損耗 −9%（零尾氣）',
        lossLabelEn: 'SiC inverter + single gear loss −9%',
        steps: ['60 kWh 高壓電池', 'SiC 碳化矽逆變器', '永磁馬達瞬時驅輪'],
        stepsEn: ['60 kWh HV Pack', 'SiC Inverter', 'PMSM Direct Drive'],
        activeNodes: ['node-bev-batt', 'node-bev-inv', 'node-bev-mot', 'node-bev-whl'],
        activeLines: ['svg-bev-batt-inv', 'svg-bev-inv-mot', 'svg-bev-mot-whl'],
        note: '停等紅燈零怠速損耗、起步即全扭力，都會能效高達 6.7–7.1 km/kWh 且零尾氣。',
        noteEn: 'Zero idling waste and instant torque deliver 6.7–7.1 km/kWh with zero urban tailpipe emissions.'
      }
    },
    accel: {
      label: '中速超車／爬坡強加速',
      labelEn: 'Mid-Speed Passing & Hill Climb',
      series: {
        modeTag: '串聯雙重供電（引擎發電＋電池）',
        modeTagEn: 'Series Dual Supply (Engine Gen + Battery)',
        effPct: 72,
        lossLabel: '引擎發電→馬達雙重轉換損耗 −28%',
        lossLabelEn: 'Gen-to-motor dual conversion loss −28%',
        steps: ['引擎定速發電', '與電池於 PCU 匯流', '馬達爆發 280 Nm'],
        stepsEn: ['Engine Generates', 'PCU + Battery Blend', '280 Nm Motor Surge'],
        activeNodes: ['node-ser-eng', 'node-ser-gen', 'node-ser-pcu', 'node-ser-batt', 'node-ser-mot', 'node-ser-whl'],
        activeLines: ['svg-ser-eng-gen', 'svg-ser-gen-pcu', 'svg-ser-batt-pcu', 'svg-ser-pcu-mot', 'svg-ser-mot-whl'],
        note: '引擎驅動發電機與電池雙重供電給馬達爆發扭力，與車輪間依舊無機械連接。',
        noteEn: 'Generator output blends with the 2.06 kWh battery at the PCU for peak motor torque—still zero mechanical axle.'
      },
      ths: {
        modeTag: '雙軸匯流衝刺（第1軸環齒＋第2軸 MG2＋鋰電）',
        modeTagEn: 'Dual-Shaft Boost (Ring Gear + Shaft-2 MG2 + Li-ion)',
        effPct: 81,
        lossLabel: '72% 機械直傳減少電能轉換（損耗 −19%）',
        lossLabelEn: '72% mech path cuts elec loss (−19% total)',
        steps: ['PSD 分流 72% 機械直傳', 'MG1＋鋰電過調變匯流', '第 2 軸 MG2 疊加加速'],
        stepsEn: ['72% Mech via PSD', 'MG1 + Li-ion Over-Mod', 'Shaft-2 MG2 Boost'],
        activeNodes: ['node-ths-eng', 'node-ths-psd', 'node-ths-mg1', 'node-ths-pcu', 'node-ths-batt', 'node-ths-mg2', 'node-ths-whl'],
        activeLines: ['svg-ths-eng-psd', 'svg-ths-psd-ring', 'svg-ths-psd-mg1', 'svg-ths-mg1-pcu', 'svg-ths-batt-pcu', 'svg-ths-pcu-mg2', 'svg-ths-mg2-whl'],
        note: '引擎扭力 72% 機械直傳副軸，同時 MG1 與鋰電匯流驅動 MG2 疊加扭力，抑制引擎乾吼。',
        noteEn: '72% of engine torque goes mechanically to the countershaft while MG1 + Li-ion boost Shaft-2 MG2.'
      },
      ehev: {
        modeTag: 'Hybrid 串聯增程（離合器仍斷開）',
        modeTagEn: 'Series Hybrid Boost (Clutch Open)',
        effPct: 75,
        lossLabel: '串聯發電轉換損耗 −25%（線性電推力）',
        lossLabelEn: 'Series gen conversion −25% (Linear thrust)',
        steps: ['引擎專職發電', '電池並聯補電', '135 kW 馬達線性衝刺'],
        stepsEn: ['Engine Runs Gen', 'Battery Boosts Bus', '135 kW Linear Pull'],
        clutchLocked: false,
        clutchText: '目前：斷開 OPEN',
        clutchTextEn: 'State: OPEN',
        activeNodes: ['node-ehev-eng', 'node-ehev-gen', 'node-ehev-batt', 'node-ehev-mot', 'node-ehev-whl'],
        activeLines: ['svg-ehev-eng-gen', 'svg-ehev-gen-mot', 'svg-ehev-batt-mot', 'svg-ehev-mot-whl'],
        note: '爬坡超車時離合器依然斷開，引擎專職發電並會同電池驅動 135 kW 馬達線性衝刺。',
        noteEn: 'Clutch stays open during climbing; engine generator and battery pool power into the 135 kW motor.'
      },
      bev: {
        modeTag: '高壓電池＋SiC 瞬時全扭力',
        modeTagEn: 'HV Battery + SiC Instant Peak Torque',
        effPct: 89,
        lossLabel: '高電流電池內阻＋逆變損耗 −11%',
        lossLabelEn: 'High-current I²R + inverter loss −11%',
        steps: ['高壓電池大電流放電', 'SiC 低損耗逆變', '無降檔遲滯瞬時加速'],
        stepsEn: ['HV Surge Discharge', 'Low-Loss SiC Stage', 'Zero-Lag Peak Torque'],
        activeNodes: ['node-bev-batt', 'node-bev-inv', 'node-bev-mot', 'node-bev-whl'],
        activeLines: ['svg-bev-batt-inv', 'svg-bev-inv-mot', 'svg-bev-mot-whl'],
        note: '60 kWh 電池大電流放電經 SiC 逆變器毫秒釋放峰值扭力，無變速箱降檔遲滯。',
        noteEn: 'High-current output through SiC inverters delivers instant peak torque with zero downshift lag.'
      }
    },
    highway: {
      label: '國道高速巡航 (90–110 km/h)',
      labelEn: 'Freeway Highway Cruise (90–110 km/h)',
      series: {
        modeTag: '全時串聯發電（雙重轉換損耗）',
        modeTagEn: 'Continuous Series Gen (Dual Conversion Loss)',
        effPct: 71,
        lossLabel: '無機械直連 · 二次電能轉換損耗 −14%',
        lossLabelEn: 'No direct clutch · dual elec loss −14%',
        steps: ['引擎持續發電', '機械→電→機械雙轉換', '高速 19.0 km/L'],
        stepsEn: ['Continuous Engine Gen', 'Mech→Elec→Mech Path', '19.0 km/L Highway'],
        activeNodes: ['node-ser-eng', 'node-ser-gen', 'node-ser-pcu', 'node-ser-mot', 'node-ser-whl'],
        activeLines: ['svg-ser-eng-gen', 'svg-ser-gen-pcu', 'svg-ser-pcu-mot', 'svg-ser-mot-whl'],
        note: '無直連離合器，高速仍須「機械→電→機械」二次轉換，高速油耗略遜串並聯油電。',
        noteEn: 'Lacking a lock-up clutch, freeway cruising incurs double energy conversion (19.0 km/L highway).'
      },
      ths: {
        modeTag: '第1軸機械主驅 (~72%)＋平行軸低損調速',
        modeTagEn: 'Shaft-1 Mechanical Drive (~72%) + Low-Loss Parallel Gear',
        effPct: 84,
        lossLabel: '機械直傳為主 · 齒輪攪油損耗降 25%',
        lossLabelEn: '72% mechanical · gear churn cut 25%',
        steps: ['41% 高效引擎巡航', '第 1 軸環齒 72% 直傳', '第 2 軸低損調速'],
        stepsEn: ['41% Engine Sweet Spot', '72% Ring-Gear Direct', 'Low-Loss Speed Trim'],
        activeNodes: ['node-ths-eng', 'node-ths-psd', 'node-ths-mg1', 'node-ths-pcu', 'node-ths-mg2', 'node-ths-whl'],
        activeLines: ['svg-ths-eng-psd', 'svg-ths-psd-ring', 'svg-ths-psd-mg1', 'svg-ths-mg1-pcu', 'svg-ths-pcu-mg2', 'svg-ths-mg2-whl'],
        note: '41% 熱效率引擎維持低轉甜區，主體扭力機械直傳副軸，平行軸減速齒降損 25%。',
        noteEn: 'The 41%-efficiency engine holds its sweet spot with ~72% mechanical flow and 25% lower gear loss.'
      },
      ehev: {
        modeTag: 'Engine 高速直連（離合器鎖定）',
        modeTagEn: 'Direct Engine Drive (Clutch LOCKED)',
        effPct: 92,
        lossLabel: '離合器鎖定繞開電損 · 僅齒輪損耗 −8%',
        lossLabelEn: 'Clutch locked bypasses elec loss (−8%)',
        steps: ['直連離合器鎖定', '41% 引擎直接驅輪', '高速 21.4 km/L'],
        stepsEn: ['Overdrive Clutch LOCK', '41% Engine Direct', '21.4 km/L Highway'],
        clutchLocked: true,
        clutchText: '目前：鎖定 LOCK',
        clutchTextEn: 'State: LOCKED',
        activeNodes: ['node-ehev-eng', 'node-ehev-clutch', 'node-ehev-whl'],
        activeLines: ['svg-ehev-eng-clutch', 'svg-ehev-clutch-whl'],
        note: '超比檔直連離合器接合鎖定，引擎直接機械驅輪，徹底繞開馬達發電轉換損耗。',
        noteEn: 'Overdrive lock-up clutch engages so the engine drives wheels directly, bypassing electrical loss.'
      },
      bev: {
        modeTag: '單速直驅巡航（風阻隨車速平方增）',
        modeTagEn: 'Single-Speed Cruise (Drag Scales w/ v²)',
        effPct: 86,
        lossLabel: '高速風阻驟增 · 較市區電耗降 −17%',
        lossLabelEn: 'Aero drag v² cuts range −17% vs city',
        steps: ['電池穩定供電', '單速直驅高轉速', '高速 5.4–5.9 km/kWh'],
        stepsEn: ['Steady HV Feed', 'Single-Speed High RPM', '5.4–5.9 km/kWh Hwy'],
        activeNodes: ['node-bev-batt', 'node-bev-inv', 'node-bev-mot', 'node-bev-whl'],
        activeLines: ['svg-bev-batt-inv', 'svg-bev-inv-mot', 'svg-bev-mot-whl'],
        note: '高速空氣阻力隨車速平方攀升且缺乏減速回充，高速電耗較市區下降約 15–20%。',
        noteEn: 'Aero drag scales with v² with fewer regen events, trimming highway economy by ~15–20%.'
      }
    },
    regen: {
      label: '煞車減速／下坡動能回收',
      labelEn: 'Braking & Downhill Regen',
      series: {
        modeTag: 'e-Pedal 單踏板動能回收',
        modeTagEn: 'e-Pedal Regenerative Braking',
        effPct: 68,
        lossLabel: '單踏板回充效率 ~68%（2.06 kWh 緩衝）',
        lossLabelEn: 'One-pedal regen ~68% (2.06 kWh buffer)',
        steps: ['車輪動能反推', '馬達轉為發電機', '回充 2.06 kWh 電池'],
        stepsEn: ['Wheel Inertia', 'Motor Generates', '2.06 kWh Recharge'],
        activeNodes: ['node-ser-whl', 'node-ser-mot', 'node-ser-batt'],
        activeLines: ['svg-ser-whl-mot', 'svg-ser-mot-batt'],
        note: '鬆開電門即啟動 e-Pedal 減速，車輪反推馬達將煞車熱能轉回電力存入電池。',
        noteEn: 'Lifting off activates e-Pedal regen, converting braking energy back into the 2.06 kWh pack.'
      },
      ths: {
        modeTag: '第2軸 MG2 → 高倍率鋰電快充回收',
        modeTagEn: 'Shaft-2 MG2 → High-Rate Li-ion Regen',
        effPct: 72,
        lossLabel: '高倍率鋰電＋水冷 PCU 回充效率 ~72%',
        lossLabelEn: 'High-rate Li-ion + PCU regen ~72%',
        steps: ['引擎斷油熄火', 'MG2 平行軸再生發電', '高倍率鋰電快充接收'],
        stepsEn: ['Fuel Cut Off', 'Shaft-2 MG2 Regen', 'High-Rate Li-ion'],
        activeNodes: ['node-ths-whl', 'node-ths-mg2', 'node-ths-pcu', 'node-ths-batt'],
        activeLines: ['svg-ths-whl-mg2', 'svg-ths-mg2-batt'],
        note: '引擎斷油熄火，車輪帶動第 2 軸 MG2 再生發電，高倍率鋰電大幅提升瞬間回充率。',
        noteEn: 'With fuel cut, Shaft-2 MG2 recharges the high-rate Li-ion pack rapidly via the dual-cooled PCU.'
      },
      ehev: {
        modeTag: '離合器斷開 · 零引擎拖曳回充',
        modeTagEn: 'Clutch Open · Zero Engine-Drag Regen',
        effPct: 74,
        lossLabel: '離合器解耦消除反拖 · 回充效率 ~74%',
        lossLabelEn: 'Zero engine drag boosts regen to ~74%',
        steps: ['離合器完全斷開', '135 kW 馬達全力回充', '存入 1.05 kWh 電池'],
        stepsEn: ['Clutch Disengaged', '135 kW Max Regen', '1.05 kWh Storage'],
        clutchLocked: false,
        clutchText: '目前：斷開 OPEN',
        clutchTextEn: 'State: OPEN',
        activeNodes: ['node-ehev-whl', 'node-ehev-mot', 'node-ehev-batt'],
        activeLines: ['svg-ehev-whl-mot', 'svg-ehev-mot-batt'],
        note: '離合器斷開消除引擎壓縮反拖阻力，讓 135 kW 大馬達最大化回收減速動能。',
        noteEn: 'Disengaging the clutch removes engine pumping drag so the 135 kW motor maximizes regen.'
      },
      bev: {
        modeTag: '高功率再生煞車（最高 60–85 kW）',
        modeTagEn: 'High-Power Regen Braking (Up to 60–85 kW)',
        effPct: 80,
        lossLabel: '大電池承受 60–85 kW 回充（回收率 ~80%）',
        lossLabelEn: 'Large pack absorbs 60–85 kW (~80% regen)',
        steps: ['60–85 kW 強力回充', 'SiC 雙向高效率轉換', '回收 20–30% 都會動能'],
        stepsEn: ['60–85 kW Surge Regen', 'Bi-Directional SiC', '20–30% Urban Recovery'],
        activeNodes: ['node-bev-whl', 'node-bev-mot', 'node-bev-inv', 'node-bev-batt'],
        activeLines: ['svg-bev-whl-mot', 'svg-bev-mot-inv', 'svg-bev-inv-batt'],
        note: '大電池可承受高達 60–85 kW 回充功率，市區與下坡可回收 20–30% 動能並減少煞車粉塵。',
        noteEn: 'Large battery absorbs up to 60–85 kW regen, recovering 20–30% of kinetic energy in city & descents.'
      }
    }
  },

  myths: [
    {
      id: 'myth_day1',
      statement: '在台灣 2026 電網結構下，純電動車從交車第一天起，全生命週期總碳排就一定比油電車低。',
      statementEn: 'Under Taiwan’s 2026 grid, a brand-new EV has lower lifecycle CO₂ than a hybrid starting on day one.',
      answer: false,
      jumpTab: 'lifecycle',
      verdict: '迷思！出廠即背負約 4.8 噸電池碳債',
      verdictEn: 'Myth! A 60 kWh pack adds ~4.8t of upfront debt',
      explain: '60 kWh 電池製造碳排約 4.8 噸（第 5 代油電僅 0.07 噸）。在台灣 0.467 電網下，Model Y 須開滿約 14.3 萬公里才正式超越 Corolla Cross Hybrid。',
      explainEn: 'Manufacturing a 60 kWh EV battery emits ~4.8t CO₂e vs. 0.07t for a 5th-Gen HEV—requiring ~143k km on Taiwan’s 0.467 grid to break even.'
    },
    {
      id: 'myth_city',
      statement: '都會區紅綠燈多、常走走停停，油電車（HEV）因為車重多了電池，市區油耗反而比純油車差。',
      statementEn: 'Because hybrids carry an extra battery, they burn more fuel than gas cars in stop-and-go city traffic.',
      answer: false,
      jumpTab: 'comparator',
      verdict: '迷思！市區正是油電車省油主戰場',
      verdictEn: 'Myth! Stop-and-go traffic is where hybrids shine',
      explain: '油電車起步純電輔助、停紅燈引擎熄火、減速動能回收，市區油耗可達 23.5–26.2 km/L，幾乎是同級純油車（11.3–11.8 km/L）的兩倍！',
      explainEn: 'Zero idling, electric launch assist, and regen braking push urban HEV economy to 23.5–26.2 km/L—roughly double pure ICE (11.3–11.8 km/L).'
    },
    {
      id: 'myth_grid',
      statement: '若台灣 2030 年電網排碳係數從 0.467 降至 0.350 kg/kWh，純電車超越油電車的「黃金交叉里程」將縮短超過 4 萬公里。',
      statementEn: 'If Taiwan’s grid factor drops from 0.467 to 0.350 kg/kWh by 2030, the EV vs. HEV break-even distance shrinks by over 40,000 km.',
      answer: true,
      jumpTab: 'lifecycle',
      verdict: '正確！綠電每降 0.1，交叉點大幅提前',
      verdictEn: 'True! Cleaner grids slash break-even mileage',
      explain: '電網降至 0.350 時，Model Y 每公里充電排碳減少 25%，與油電車的黃金交叉從約 14.3 萬公里大幅提前至約 9.3 萬公里！',
      explainEn: 'At 0.350 kg/kWh, EV operational carbon drops 25%, pulling the break-even point forward from ~143k km to ~93k km.'
    }
  ],

  greenwashingClaims: [
    {
      id: 'gw_zero',
      label: '「100% 零碳排零污染，交車即環保」',
      labelEn: '“100% Zero Emissions & Zero Footprint on Day One”',
      risk: 84,
      level: '高風險漂綠',
      levelEn: 'High Greenwashing Risk',
      redFlags: ['只談排氣管尾氣，隱藏發電端火力碳排', '忽略 60 kWh 電池製造約 4.8 噸初始碳債'],
      redFlagsEn: ['Counts tailpipe only, hides fossil grid power', 'Omits ~4.8t upfront battery manufacturing debt'],
      truth: '在台灣 2026 電網（0.467 kg/kWh）下，純電車是「排氣管零排放」，但上游發電與大電池製造仍有碳排，須開滿 14.3 萬公里才真正贏過頂級油電車。',
      truthEn: 'On Taiwan’s 2026 grid (0.467 kg/kWh), EVs have zero tailpipe exhaust—not zero lifecycle CO₂. Full break-even vs. top HEVs takes ~143k km.'
    },
    {
      id: 'gw_selfcharge',
      label: '「免插電自充電電動車，零焦慮零污染」',
      labelEn: '“Self-Charging Electric Vehicle — Never Plug In”',
      risk: 78,
      level: '高風險漂綠',
      levelEn: 'High Greenwashing Risk',
      redFlags: ['把油電／串聯油電包裝成「電動車」', '電力 100% 仍來自燃燒汽油，並非零排放'],
      redFlagsEn: ['Rebrands a gasoline hybrid as an “electric” car', '100% of energy still originates from burning petrol'],
      truth: '無論是串聯式 e-POWER 或傳統油電，只要不插電，能量源頭都是汽油（2.263 kg CO₂e/L）。它確實比純油省油近半，但絕非零排放純電車。',
      truthEn: 'Any non-plug-in hybrid (including Series e-POWER) derives all energy from gasoline (2.263 kg/L). Great efficiency vs. ICE, but not a zero-emission EV.'
    },
    {
      id: 'gw_cheap80',
      label: '「電動車充電永遠比加油省 80%，越開越賺」',
      labelEn: '“EV Charging Always Costs 80% Less Than Gas”',
      risk: 64,
      level: '中度誇大話術',
      levelEn: 'Selective Half-Truth',
      redFlags: ['只用台電離峰家充 $2.2 計算，未提商用快充 $9–12', '忽略新車價差與 8 年二手折舊差距'],
      redFlagsEn: ['Assumes NT$2.2 off-peak home AC, ignoring NT$9–12 DC', 'Ignores MSRP gap and 8-year resale depreciation'],
      truth: '家充離峰確實可省近 75–80% 能源費；但若全靠商用 DC 快充（$9/度），年電費幾乎與高效率油電車打平，加上車價折舊後低里程族群往往油電車 TCO 更低。',
      truthEn: 'Off-peak home AC saves ~75–80% on energy, but public DC ($9/kWh) nears hybrid fuel cost—and higher MSRP depreciation raises low-mileage TCO.'
    },
    {
      id: 'gw_range1200',
      label: '「一桶油跑 1,200 公里！最環保無敵神車」',
      labelEn: '“1,200 km on One Tank — Ultimate Eco Champion”',
      risk: 52,
      level: '資訊不完整',
      levelEn: 'Incomplete Claim',
      redFlags: ['把「大油箱續航」與「低單位碳排」混為一談', '未揭露實驗室 NEDC 與真實高速／開冷氣落差'],
      redFlagsEn: ['Conflates large fuel tank range with low CO₂/km', 'Lab test figures ignore summer A/C & highway load'],
      truth: '長續航可能來自大油箱或實驗室理想工況，評估環保與否應看調和加權油耗（km/L）、每公里克碳排（g/km）以及真實冷氣／載重條件。',
      truthEn: 'Single-tank distance depends on tank size and lab cycles. True eco comparison requires weighted km/L, g CO₂e/km, and real-world climate load.'
    }
  ],

  dealerships: [
    {
      id: 'tw_toyota_tp',
      region: 'north',
      regionLabel: '北部',
      regionLabelEn: 'North',
      brand: 'Toyota',
      category: 'hev',
      name: 'TOYOTA 濱江旗艦展示中心（台北）',
      nameEn: 'TOYOTA Binjiang Flagship Showroom (Taipei)',
      address: '台北市中山區濱江街 309 號',
      addressEn: 'No. 309, Binjiang St., Zhongshan Dist., Taipei',
      models: 'Corolla Cross 汽油 / 第 5 代 Hybrid 實車試乘',
      modelsEn: 'Corolla Cross Gas & 5th-Gen Hybrid Test Drives',
      mapQuery: 'TOYOTA 濱江營業所 台北市中山區濱江街309號'
    },
    {
      id: 'tw_tesla_tp',
      region: 'north',
      regionLabel: '北部',
      regionLabelEn: 'North',
      brand: 'Tesla',
      category: 'bev',
      name: 'Tesla 台北內湖服務體驗中心',
      nameEn: 'Tesla Taipei Neihu Experience & Service Center',
      address: '台北市內湖區舊宗路二段 1 號',
      addressEn: 'No. 1, Sec. 2, Jiuzong Rd., Neihu Dist., Taipei',
      models: 'Model Y RWD 試駕 · V3/V4 超充體驗',
      modelsEn: 'Model Y RWD Test Drive · Supercharger Hub',
      mapQuery: 'Tesla 台北內湖服務體驗中心 台北市內湖區舊宗路二段1號'
    },
    {
      id: 'tw_honda_ty',
      region: 'north',
      regionLabel: '北部',
      regionLabelEn: 'North',
      brand: 'Honda',
      category: 'hev',
      name: 'Honda Cars 中壢展示暨服務中心（桃園）',
      nameEn: 'Honda Cars Zhongli Showroom (Taoyuan)',
      address: '桃園市中壢區中華路二段 165 號',
      addressEn: 'No. 165, Sec. 2, Zhonghua Rd., Zhongli Dist., Taoyuan',
      models: 'CR-V 1.5T / Civic e:HEV 雙動力預約試乘',
      modelsEn: 'CR-V 1.5T & Civic e:HEV Dual-Mode Test Drives',
      mapQuery: 'Honda Cars 中壢 桃園市中壢區中華路二段165號'
    },
    {
      id: 'tw_luxgen_tp',
      region: 'north',
      regionLabel: '北部',
      regionLabelEn: 'North',
      brand: 'Luxgen',
      category: 'bev',
      name: 'LUXGEN 新店純電體驗中心（新北）',
      nameEn: 'LUXGEN Xindian EV Experience Center (New Taipei)',
      address: '新北市新店區中興路三段 9 號',
      addressEn: 'No. 9, Sec. 3, Zhongxing Rd., Xindian Dist., New Taipei',
      models: 'Luxgen n7 5人純粹版試駕 · 隨插即充教學',
      modelsEn: 'Luxgen n7 Test Drive · Plug & Charge Demo',
      mapQuery: 'LUXGEN 新店體驗中心 新北市新店區中興路三段9號'
    },
    {
      id: 'tw_nissan_tc',
      region: 'central',
      regionLabel: '中部',
      regionLabelEn: 'Central',
      brand: 'Nissan',
      category: 'hev',
      name: 'NISSAN 台中五權西旗艦展示中心',
      nameEn: 'NISSAN Taichung Wuquan West Showroom',
      address: '台中市南屯區五權西路二段 1168 號',
      addressEn: 'No. 1168, Sec. 2, Wuquan W. Rd., Nantun Dist., Taichung',
      models: 'Kicks e-POWER 單踏板純電感試乘體驗',
      modelsEn: 'Kicks e-POWER e-Pedal Drive Experience',
      mapQuery: 'NISSAN 五權西路營業所 台中市南屯區五權西路二段1168號'
    },
    {
      id: 'tw_tesla_tc',
      region: 'central',
      regionLabel: '中部',
      regionLabelEn: 'Central',
      brand: 'Tesla',
      category: 'bev',
      name: 'Tesla 台中青海服務體驗中心',
      nameEn: 'Tesla Taichung Qinghai Center',
      address: '台中市西屯區青海路二段 2 號',
      addressEn: 'No. 2, Sec. 2, Qinghai Rd., Xitun Dist., Taichung',
      models: 'Model Y RWD 試乘 · 中台灣超充規劃諮詢',
      modelsEn: 'Model Y Test Drive · Central Taiwan Charging',
      mapQuery: 'Tesla 台中青海服務體驗中心 台中市西屯區青海路二段2號'
    },
    {
      id: 'tw_toyota_kh',
      region: 'south',
      regionLabel: '南部',
      regionLabelEn: 'South',
      brand: 'Toyota',
      category: 'hev',
      name: 'TOYOTA 民族旗艦展示中心（高雄）',
      nameEn: 'TOYOTA Minzu Flagship Center (Kaohsiung)',
      address: '高雄市左營區民族一路 747 號',
      addressEn: 'No. 747, Minzu 1st Rd., Zuoying Dist., Kaohsiung',
      models: 'Corolla Cross 汽油 / Hybrid 現場並排賞車',
      modelsEn: 'Corolla Cross Gas & Hybrid Side-by-Side Viewing',
      mapQuery: 'TOYOTA 高都民族營業所 高雄市左營區民族一路747號'
    },
    {
      id: 'tw_luxgen_kh',
      region: 'south',
      regionLabel: '南部',
      regionLabelEn: 'South',
      brand: 'Luxgen',
      category: 'bev',
      name: 'LUXGEN 高雄博愛純電體驗館',
      nameEn: 'LUXGEN Kaohsiung Boai EV Experience Hub',
      address: '高雄市左營區博愛三路 198 號',
      addressEn: 'No. 198, Boai 3rd Rd., Zuoying Dist., Kaohsiung',
      models: 'Luxgen n7 實車試駕 · 家用充電樁場勘諮詢',
      modelsEn: 'Luxgen n7 Test Drive · Home Charger Survey',
      mapQuery: 'LUXGEN 高雄博愛體驗中心 高雄市左營區博愛三路198號'
    },
    {
      id: 'tw_honda_hl',
      region: 'east',
      regionLabel: '東部',
      regionLabelEn: 'East',
      brand: 'Honda',
      category: 'hev',
      name: 'Honda Cars 花蓮展示暨服務中心',
      nameEn: 'Honda Cars Hualien Showroom & Service',
      address: '花蓮縣吉安鄉中央路三段 416 號',
      addressEn: 'No. 416, Sec. 3, Zhongyang Rd., Ji’an, Hualien',
      models: 'CR-V 1.5T / e:HEV 蘇花長途試駕諮詢',
      modelsEn: 'CR-V & e:HEV East-Coast Highway Consultation',
      mapQuery: 'Honda Cars 花蓮 花蓮縣吉安鄉中央路三段416號'
    }
  ]
};
