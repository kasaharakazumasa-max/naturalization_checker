document.addEventListener('DOMContentLoaded', () => {
  // --- 1. 初期データ設定 ---
  
  const prefs = window.JURISDICTION_DATA || [];

  const prefSelect = document.getElementById('pref');
  const citySelect = document.getElementById('city');

  // 都道府県プルダウンの生成
  prefs.forEach(p => {
    const option = document.createElement('option');
    option.value = p.name;
    option.textContent = p.name;
    prefSelect.appendChild(option);
  });

  // 都道府県変更時の市区町村プルダウン更新
  prefSelect.addEventListener('change', (e) => {
    const selectedPrefName = e.target.value;
    citySelect.innerHTML = '<option value="">市区町村</option>';
    
    if (selectedPrefName) {
      citySelect.disabled = false;
      const prefData = prefs.find(p => p.name === selectedPrefName);
      if (prefData) {
        Object.keys(prefData.bureaus).forEach(city => {
          const option = document.createElement('option');
          option.value = city;
          option.textContent = city;
          citySelect.appendChild(option);
        });
      }
    } else {
      citySelect.disabled = true;
    }
  });


  // --- 2. UI条件付き表示の制御 ---
  
  // 配偶者の有無
  const spouseRadios = document.querySelectorAll('input[name="has-spouse"]');
  const spouseDetails = document.getElementById('spouse-details');
  const jpSpouseLabel = document.getElementById('jp-spouse-label');
  
  // 初期表示時の設定
  const initialSpouseVal = document.querySelector('input[name="has-spouse"]:checked')?.value;
  if (initialSpouseVal !== 'あり' && jpSpouseLabel) {
    jpSpouseLabel.style.display = 'none';
  }

  spouseRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      if (e.target.value === 'あり') {
        spouseDetails.classList.remove('hidden');
        if (jpSpouseLabel) jpSpouseLabel.style.display = 'flex';
      } else {
        spouseDetails.classList.add('hidden');
        if (jpSpouseLabel) {
          jpSpouseLabel.style.display = 'none';
          // チェックを外す
          const jpSpouseCheckbox = jpSpouseLabel.querySelector('input');
          if (jpSpouseCheckbox) jpSpouseCheckbox.checked = false;
        }
      }
    });
  });

  // 在留資格の変遷（空白期間の有無）
  const visaChangeSelect = document.getElementById('visa-change-history');
  const visaGapSection = document.getElementById('visa-gap-section');
  visaChangeSelect.addEventListener('change', (e) => {
    if (e.target.value !== '変更なし') {
      visaGapSection.classList.remove('hidden');
    } else {
      visaGapSection.classList.add('hidden');
    }
  });

  // 職業（経営者）
  const occupationSelect = document.getElementById('occupation');
  const managerDetails = document.getElementById('manager-details');
  occupationSelect.addEventListener('change', (e) => {
    if (e.target.value === '経営者') {
      managerDetails.classList.remove('hidden');
    } else {
      managerDetails.classList.add('hidden');
    }
  });


  // --- 3. 診断ロジック ---
  const evaluateBtn = document.getElementById('evaluate-btn');
  const resultSection = document.getElementById('result-section');
  const evaluationBadge = document.getElementById('evaluation-badge');
  const evaluationTitle = document.getElementById('evaluation-title');
  const evaluationMessage = document.getElementById('evaluation-message');
  const missingRequirementsList = document.getElementById('missing-requirements-list');
  const documentChecklist = document.getElementById('document-checklist');
  const legalBureauInfo = document.getElementById('legal-bureau-info');

  evaluateBtn.addEventListener('click', () => {
    resultSection.classList.remove('hidden');
    
    // スムーズスクロール
    resultSection.scrollIntoView({ behavior: 'smooth' });
    
    runEvaluation();
  });

  function getVal(id) {
    return document.getElementById(id).value;
  }

  function getRadioVal(name) {
    const el = document.querySelector(`input[name="${name}"]:checked`);
    return el ? el.value : '';
  }

  function getCheckboxVals(name) {
    const els = document.querySelectorAll(`input[name="${name}"]:checked`);
    return Array.from(els).map(el => el.value);
  }

  function runEvaluation() {
    let missingReqs = [];
    let docs = [];
    let score = 100; // 便宜上のスコア制。減点方式で判定。
    
    // 1. 居住要件のチェック
    const resYears = getVal('residence-years');
    if (resYears === '1年未満' || resYears === '1〜3年' || resYears === '3〜5年') {
      missingReqs.push('居住要件：日本への引き続きの在留が5年（特別帰化の場合は短縮あり）に満たない可能性があります。就労歴や婚姻歴を詳細に確認してください。');
      score -= 30;
    }
    const daysOut = getVal('days-out-of-japan');
    if (daysOut === '150日以上') {
      missingReqs.push('居住要件：「引き続き」の要件がリセットされている可能性が高いです（年間150日以上の出国）。');
      score -= 40;
    }

    // 在留資格の安定性
    const visaPeriod = getVal('visa-period');
    if (visaPeriod === '1年') {
      missingReqs.push('在留期間要件：現在の在留期間が「3年」以上であることが求められます（現在は1年）。');
      score -= 30;
    }

    // 2. 素行要件
    const traffic = getVal('traffic-violation');
    if (traffic === '3回以上') {
      missingReqs.push('素行要件：交通違反が直近5年で複数回あるため、経過観察が必要になる可能性があります。');
      score -= 20;
    }
    const criminal = getVal('criminal-record');
    if (criminal !== 'なし' && criminal !== '') {
      missingReqs.push(`素行要件：刑事罰（${criminal}）があります。一定期間の経過が必要です。`);
      score -= 50;
    }
    
    // 税金等
    const taxKeys = [
      { id: 'resident-tax', name: '住民税' },
      { id: 'health-insurance', name: '健康保険料' },
      { id: 'national-pension', name: '国民年金' },
      { id: 'social-insurance', name: '社会保険' },
      { id: 'income-tax', name: '所得税' }
    ];
    let taxIssues = [];
    taxKeys.forEach(tax => {
      const val = getVal(tax.id);
      if (val.includes('滞納') || val.includes('未納') || val === '加入していない') {
        taxIssues.push(tax.name);
      }
    });
    if (taxIssues.length > 0) {
      missingReqs.push(`素行要件（納税・公的義務）：${taxIssues.join('、')}に未納・滞納があります。完納してから申請する必要があります。`);
      score -= 40;
    }

    // 3. 生計要件
    const occupationVal = getVal('occupation');
    if (occupationVal === '経営者') {
      const companyProfit3yrs = getVal('company-profit-3yrs');
      if (companyProfit3yrs === '直近が赤字（債務超過あり）') {
        missingReqs.push('生計要件（会社経営）：直近が赤字でかつ債務超過の場合、経営者自身の生計要件を満たさないと判断される可能性が極めて高いです。');
        score -= 40;
      } else if (companyProfit3yrs === '直近が赤字（債務超過なし）') {
        missingReqs.push('生計要件（会社経営）：直近が赤字の場合、事業計画書等で今後の黒字化の見通しを合理的に説明する必要があります。');
        score -= 15;
      } else if (companyProfit3yrs === '赤字の期があるが直近は黒字') {
        missingReqs.push('生計要件（会社経営）：過去3年内に赤字の期がある場合、業績の安定性について追加の説明書類（事業計画など）が求められることがあります。');
        score -= 5;
      } else if (companyProfit3yrs === '設立から3年未満') {
        missingReqs.push('生計要件（会社経営）：設立から3年未満の場合、事業の安定性がまだ見極められないとして、より厳格に審査される傾向があります。');
        score -= 10;
      }
    }

    const income = getVal('annual-income');
    const household = getVal('household-income');
    const welfare = getRadioVal('welfare-history');
    if (welfare === 'あり') {
      missingReqs.push('生計要件：生活保護受給歴がある場合、独立して生計を営めることの立証が非常に厳しくなります。');
      score -= 30;
    }
    if (income === '100万未満' && household === '200万未満') {
      missingReqs.push('生計要件：世帯としての生計維持能力について、詳細な立証・説明が求められます。');
      score -= 20;
    }

    // 4. 日本語要件
    const jpElem = getVal('elementary-level');
    if (jpElem === 'できない') {
      missingReqs.push('日本語要件：小学校3年生程度の日本語能力（読み書き・会話）が不足していると判断される可能性があります。');
      score -= 20;
    }

    // 5. 国籍に関する特段の事情
    const nationality = getVal('nationality');
    if (nationality === '韓国') {
      missingReqs.push('国籍特例（韓国）：韓国の家族関係登録簿記録事項証明書（基本証明書・家族関係証明書等）の取得・翻訳が必要です。なお、特別永住者の場合は居住要件等が一部緩和されます。');
    } else if (nationality === '中国') {
      missingReqs.push('国籍特例（中国）：中国は二重国籍を認めていないため、帰化の要件を満たす見込みが出た段階で中国国籍の離脱手続き（国籍証書の取得など）を行う必要があります。本国の身分関係公証書の取得も必須です。');
    } else if (nationality === '台湾') {
      missingReqs.push('国籍特例（台湾）：台湾の戸籍謄本（全戸）の取得と翻訳が必要です。');
    } else if (nationality === 'フィリピン') {
      missingReqs.push('国籍特例（フィリピン）：出生証明書、婚姻証明書（PSA発行のもの）など本国書類の取得が必要です。フィリピン大使館での国籍離脱手続き等の確認も必要です。');
    } else if (nationality === 'アメリカ' || nationality === 'ブラジル') {
      missingReqs.push(`国籍特例（${nationality}）：本国の身分証明書類の取得に時間と手間がかかる場合があるため、早めの準備が必要です。`);
    } else if (nationality === 'ベトナム' || nationality === 'ネパール') {
      missingReqs.push(`国籍特例（${nationality}）：本国の身分証明書（出生証明等）の取得と正確な翻訳が求められます。`);
    }

    // --- 総合判定 ---
    if (score >= 80 && missingReqs.length === 0) {
      evaluationBadge.className = 'badge success';
      evaluationBadge.textContent = '帰化の可能性が高い';
      evaluationTitle.textContent = '基本要件を満たしている可能性が高いです';
      evaluationTitle.style.color = 'var(--success-color)';
      evaluationMessage.textContent = 'ヒアリング内容からは大きな問題は見受けられません。必要書類の収集を進めて申請準備に入ることが可能です。';
      missingReqs.push('特段の不足要件は見当たりません（詳細な経歴書等で要最終確認）。');
    } else if (score >= 50) {
      evaluationBadge.className = 'badge warning';
      evaluationBadge.textContent = '要件のリカバリーが必要';
      evaluationTitle.textContent = 'いくつか課題があります';
      evaluationTitle.style.color = '#b45309'; // var(--warning-color) darker
      evaluationMessage.textContent = '不足している要件を補うための対応（未納分の支払い等）が必要です。';
    } else {
      evaluationBadge.className = 'badge danger';
      evaluationBadge.textContent = '帰化申請は現在困難';
      evaluationTitle.textContent = '申請時期の見送りをご提案します';
      evaluationTitle.style.color = 'var(--danger-color)';
      evaluationMessage.textContent = '国籍法が定める基本要件を満たしていない項目が複数あります。期間を置いて再検討することをお勧めします。';
    }

    // 不足要件リストの描画
    missingRequirementsList.innerHTML = '';
    missingReqs.forEach(req => {
      const li = document.createElement('li');
      li.textContent = req;
      missingRequirementsList.appendChild(li);
    });

    // --- 管轄法務局の表示 ---
    const pref = getVal('pref');
    const city = getVal('city');
    if (pref && city) {
      const prefData = prefs.find(p => p.name === pref);
      const bureau = prefData ? (prefData.bureaus[city] || prefData.bureaus['その他']) : '管轄法務局にお問い合わせください';
      legalBureauInfo.innerHTML = `<strong>${bureau}</strong><br><span style="font-size:0.9em;color:var(--text-muted);">${pref}${city}を管轄しています。事前相談の予約が必要です。</span>`;
    } else {
      legalBureauInfo.textContent = '住所が入力されていないため特定できません。';
    }

    // --- 必要書類のチェックリスト生成 ---
    docs.push('帰化許可申請書（写真貼付）');
    docs.push('親族の概要を記載した書面');
    docs.push('履歴書（その1、その2）');
    docs.push('帰化の動機書');
    docs.push('国籍を証明する書類（本国の戸籍謄本、国籍証明書など）');
    docs.push('身分関係を証明する書類（出生証明書、婚姻証明書など）');
    docs.push('住民票の写し（世帯全員分）');
    
    // 職業による分岐
    const occupation = getVal('occupation');
    if (occupation === '会社員' || occupation === 'パート・アルバイト') {
      docs.push('在勤及び給与証明書');
      docs.push('源泉徴収票');
      docs.push('市・府・都・道・県民税の納税証明書及び課税証明書');
    } else if (occupation === '自営業' || occupation === '経営者') {
      docs.push('確定申告書の控え、決算報告書（法人）');
      docs.push('法人税・消費税の納税証明書');
      docs.push('法人登記簿謄本');
    }

    // その他
    if (getVal('traffic-violation') !== 'なし') {
      docs.push('運転記録証明書（過去5年分）');
    }

    const docsChecklistHtml = docs.map(doc => `<li>${doc}</li>`).join('');
    documentChecklist.innerHTML = docsChecklistHtml;

  }

  // --- 4. 印刷機能 ---
  const printBtn = document.getElementById('print-btn');
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      window.print();
    });
  }

});
