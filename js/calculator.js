/**
 * 台灣油電／電動車碳排比較器 — 核心物理與生命週期碳排計算引擎
 */

window.TWCarbonCalculator = {
  /**
   * 依市區/高速里程比例計算調和平均綜合能效 (km/L 或 km/kWh)
   * 物理意義：總耗能 = 市區里程/市區能效 + 高速里程/高速能效
   */
  calcWeightedEfficiency(cityEff, hwyEff, cityRatioPercent) {
    const rCity = Math.max(0, Math.min(100, Number(cityRatioPercent))) / 100;
    const rHwy = 1 - rCity;
    const consumptionPerKm = (rCity / cityEff) + (rHwy / hwyEff);
    return consumptionPerKm > 0 ? (1 / consumptionPerKm) : cityEff;
  },

  /**
   * 計算台電電動車專用「時間電價」加權家充電價 (NT$/kWh)
   */
  calcTouHomeRate(offPeakRatioPercent) {
    const rOff = Math.max(0, Math.min(100, Number(offPeakRatioPercent))) / 100;
    const offRate = window.TW_CARBON_DATA?.constants?.touOffPeakRate || 2.2;
    const peakRate = window.TW_CARBON_DATA?.constants?.touPeakBlendedRate || 7.4;
    return Math.round((rOff * offRate + (1 - rOff) * peakRate) * 100) / 100;
  },

  /**
   * 計算台灣真實氣候與負載耗能修正倍率（夏季冷氣、山區爬坡、滿載乘員）
   */
  calcRealWorldPenalty(category, flags) {
    if (!flags || typeof flags !== 'object') return 0;
    const mods = window.TW_CARBON_DATA?.modifiers;
    if (!mods) return 0;
    const key = category === 'bev' ? 'bev' : (category === 'hev' ? 'hev' : 'ice');
    let penalty = 0;
    if (flags.summerAc && mods.summerAc) penalty += mods.summerAc[key] || 0;
    if (flags.mountain && mods.mountain) penalty += mods.mountain[key] || 0;
    if (flags.fullLoad && mods.fullLoad) penalty += mods.fullLoad[key] || 0;
    return penalty;
  },

  /**
   * 計算單一車款於指定參數下之年度與持有期間表現
   */
  evaluateVehicle(vehicle, params) {
    const {
      annualKm,
      years,
      cityRatio,
      gasPrice,
      blendedElecPrice,
      gridFactor,
      gasolineFactor,
      batteryMfgFactor,
      bevBatteryKwhOverride,
      realWorldFlags
    } = params;

    const baseWeightedEff = this.calcWeightedEfficiency(vehicle.cityEff, vehicle.hwyEff, cityRatio);
    const penaltyRatio = this.calcRealWorldPenalty(vehicle.category, realWorldFlags);
    const weightedEff = baseWeightedEff / (1 + penaltyRatio);
    const consumptionPerKm = 1 / weightedEff; // L/km or kWh/km
    const annualConsumption = annualKm * consumptionPerKm;

    const isBev = vehicle.category === 'bev';
    const emissionFactor = isBev ? gridFactor : gasolineFactor;
    const unitEnergyPrice = isBev ? blendedElecPrice : gasPrice;

    const co2PerKm = consumptionPerKm * emissionFactor; // kg CO2e / km
    const annualCo2 = annualKm * co2PerKm;              // kg CO2e / yr
    const totalUseCo2 = annualCo2 * years;              // kg CO2e over ownership

    const annualCost = annualConsumption * unitEnergyPrice; // NT$ / yr
    const totalEnergyCost = annualCost * years;             // NT$ over ownership

    const effectiveBatteryKwh = isBev && typeof bevBatteryKwhOverride === 'number'
      ? bevBatteryKwhOverride
      : vehicle.batteryKwh;

    const batteryMfgCo2 = effectiveBatteryKwh * batteryMfgFactor; // kg CO2e

    return {
      vehicle,
      baseWeightedEff,
      penaltyRatio,
      weightedEff,
      consumptionPerKm,
      annualConsumption,
      co2PerKm,
      annualCo2,
      totalUseCo2,
      annualCost,
      totalEnergyCost,
      effectiveBatteryKwh,
      batteryMfgCo2,
      lifecycleTotalCo2: window.TW_CARBON_DATA.constants.baseVehicleBodyCarbon + batteryMfgCo2 + totalUseCo2
    };
  },

  /**
   * 計算生命週期黃金交叉里程 (km)
   * 當 BEV 初始電池碳排較高，但每公里行駛碳排較低時，求解累積碳排相等之里程
   */
  calcCrossoverKm(targetEval, bevEval) {
    const initialDebtDiff = bevEval.batteryMfgCo2 - targetEval.batteryMfgCo2; // kg CO2e
    const perKmSaving = targetEval.co2PerKm - bevEval.co2PerKm;               // kg CO2e / km

    if (initialDebtDiff <= 0) {
      return { status: 'immediate', km: 0 };
    }
    if (perKmSaving <= 0.00001) {
      return { status: 'never', km: Infinity };
    }
    const crossKm = initialDebtDiff / perKmSaving;
    return { status: 'valid', km: crossKm };
  },

  /**
   * 產生 0–20 萬公里 (每 1 萬公里一個節點) 之全生命週期累積碳排曲線 (單位：公噸 t CO2e 或 kg CO2e)
   */
  buildLifecycleSeries(iceEval, hevEval, bevEval) {
    const baseBody = window.TW_CARBON_DATA.constants.baseVehicleBodyCarbon;
    const isEn = typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('en');
    const stepsWanKm = [];
    const iceCurve = [];
    const hevCurve = [];
    const bevCurve = [];

    for (let wan = 0; wan <= 20; wan += 1) {
      const km = wan * 10000;
      stepsWanKm.push(isEn ? (wan === 0 ? '0' : `${wan * 10}k`) : `${wan}萬`);
      iceCurve.push(Math.round(baseBody + iceEval.batteryMfgCo2 + iceEval.co2PerKm * km));
      hevCurve.push(Math.round(baseBody + hevEval.batteryMfgCo2 + hevEval.co2PerKm * km));
      bevCurve.push(Math.round(baseBody + bevEval.batteryMfgCo2 + bevEval.co2PerKm * km));
    }

    return { stepsWanKm, iceCurve, hevCurve, bevCurve };
  },

  /**
   * 台灣全持有成本 TCO (Total Cost of Ownership) 財務評估引擎
   * 整合：購車價差、牌照稅＋燃料費、定期保養耗材、能源花費與二手預估殘值折舊
   */
  evaluateTCO(vehicle, evalRes, params) {
    const years = Math.max(1, Number(params.years || 8));
    const annualKm = Math.max(0, Number(params.annualKm || 15000));
    const totalKm = annualKm * years;
    const isBev = vehicle.category === 'bev';
    const isHev = vehicle.category === 'hev';

    const purchasePrice = Number(vehicle.priceNtd) > 0
      ? Number(vehicle.priceNtd)
      : (isBev ? 1400000 : isHev ? 1050000 : 880000);
    const annualTax = typeof vehicle.annualTaxNtd === 'number'
      ? vehicle.annualTaxNtd
      : (isBev ? 0 : 11920);
    const annualMaint = Number(vehicle.annualMaintNtd) > 0
      ? Number(vehicle.annualMaintNtd)
      : (isBev ? 6000 : isHev ? 10800 : 12500);
    const residual8 = Number(vehicle.residualRate8Yr) > 0
      ? Number(vehicle.residualRate8Yr)
      : (isBev ? 0.37 : isHev ? 0.46 : 0.43);

    // 依持有年數與累積里程估算二手殘值
    const ageFactor = Math.pow(residual8, years / 8);
    const kmFactor = Math.max(0.74, Math.min(1.08, 1 - ((totalKm - 120000) / 300000) * 0.24));
    const clampedRate = Math.max(0.08, Math.min(0.86, ageFactor * kmFactor));
    const estimatedResale = Math.round(purchasePrice * clampedRate);
    const netDepreciation = Math.max(0, purchasePrice - estimatedResale);

    const totalEnergyCost = Math.round(evalRes.totalEnergyCost);
    const totalTaxCost = Math.round(annualTax * years);
    const totalMaintCost = Math.round(annualMaint * years);
    const annualOperatingCost = Math.round(evalRes.annualCost + annualTax + annualMaint);

    const netTco = netDepreciation + totalEnergyCost + totalTaxCost + totalMaintCost;
    const totalCashOutflow = purchasePrice + totalEnergyCost + totalTaxCost + totalMaintCost;
    const monthlyNetCost = Math.round(netTco / (years * 12));

    return {
      purchasePrice,
      estimatedResale,
      netDepreciation,
      totalEnergyCost,
      totalTaxCost,
      totalMaintCost,
      annualTax,
      annualMaint,
      annualOperatingCost,
      netTco,
      totalCashOutflow,
      monthlyNetCost
    };
  },

  /**
   * 計算相對純油車之「車價價差財務回本年數」（以每年油電費＋稅金＋保養總節省額計）
   */
  calcFinancialPayback(iceTco, targetTco) {
    const priceDiff = targetTco.purchasePrice - iceTco.purchasePrice;
    const annualSaving = iceTco.annualOperatingCost - targetTco.annualOperatingCost;

    if (priceDiff <= 0) {
      return { status: 'cheaper', years: 0, priceDiff, annualSaving };
    }
    if (annualSaving <= 100) {
      return { status: 'never', years: Infinity, priceDiff, annualSaving };
    }
    return {
      status: 'valid',
      years: priceDiff / annualSaving,
      priceDiff,
      annualSaving
    };
  }
};
