const SUPABASE_URL = 'https://twusocutiijgmispynhu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ENbKD5eFymyr_xc9Enuq1A_H8cOMJ5B';
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxP3hH8JE_xbmiYjR0rBHISMFeUegcu2qmAtn_-jMk8K7XuaOP2HaUgCodMUiFNPCv2RQ/exec';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const authScreen = document.getElementById('gab-auth-screen');
const appScreen = document.getElementById('gab-app-screen');
const gabAlert = document.getElementById('gab-alert');

let equipePerfil = null;
let ocorrencias = [];
let perfisMap = {};
let ocorrenciaSelecionada = null;
let apoiosSelecionados = [];

function showGabAlert(msg) {
  gabAlert.textContent = msg;
  gabAlert.classList.remove('hidden');
}

// MODELO PADRÃO DE ENCAMINHAMENTO (AUTOR + TODOS OS APOIADORES)
function gerarFormatoPadrao(oc, perfilAutor, apoios, destino, despacho) {
  const dataReg = new Date(oc.created_at).toLocaleDateString('pt-BR');

  const formatarPessoa = (idx, rotulo, p, fallbackNome) => {
    const nasc = p?.data_nascimento
      ? new Date(p.data_nascimento + 'T00:00:00').toLocaleDateString('pt-BR')
      : 'Não informado';
    const wpp = p?.whatsapp || 'Não informado';
    const bairro = p?.bairro || 'Não informado';

    return [
      `${idx}. *${rotulo}:* ${p?.nome_completo || fallbackNome || 'Não informado'}`,
      `   • WhatsApp: ${wpp}`,
      `   • Bairro de residência: ${bairro}`,
      `   • Data de nascimento: ${nasc}`
    ].join('\n');
  };

  const pessoas = [
    formatarPessoa(1, 'Autor da ocorrência', perfilAutor, oc.autor_nome)
  ];

  const idsListados = new Set([oc.user_id]);
  let numPessoa = 2;

  for (const apoio of (apoios || [])) {
    if (idsListados.has(apoio.user_id)) continue;
    idsListados.add(apoio.user_id);

    const perfilApoiador = perfisMap[apoio.user_id];
    pessoas.push(
      formatarPessoa(numPessoa++, 'Concordou / Apoiou', perfilApoiador, 'Morador')
    );
  }

  return [
    `*ENCAMINHAMENTO INTERNO - VOZ DO BAIRRO*`,
    `*Protocolo:* #${oc.id} (${dataReg})`,
    `*Destino:* ${destino}`,
    ``,
    `*PESSOAS VINCULADAS (${pessoas.length})*`,
    ...pessoas,
    ``,
    `*DADOS DA OCORRÊNCIA*`,
    `• Categoria: ${oc.categoria}`,
    `• Bairro do problema: ${oc.bairro}`,
    `• Endereço/Referência: ${oc.endereco}`,
    `• Relato: ${oc.descricao}`,
    `• Total de apoios: ${oc.cobrancas}`,
    `• Foto anexada: ${oc.foto_base64 ? 'Sim (disponível no painel)' : 'Não'}`,
    ``,
    `*DESPACHO INTERNO:* ${despacho || 'Segue para providências.'}`
  ].join('\n');
}

// LOGIN DA EQUIPE
document.getElementById('gab-login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  gabAlert.classList.add('hidden');
  const email = document.getElementById('gab-email').value.trim();
  const password = document.getElementById('gab-password').value;
  const btn = document.getElementById('btn-gab-login');

  btn.disabled = true;
  btn.textContent = 'Verificando acesso...';

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    showGabAlert('E-mail ou senha inválidos.');
    btn.disabled = false;
    btn.textContent = 'Entrar no Painel Interno';
    return;
  }

  await verificarEAbrirPainel(data.user);
  btn.disabled = false;
  btn.textContent = 'Entrar no Painel Interno';
});

async function verificarEAbrirPainel(user) {
  const { data: perfil, error } = await sb
    .from('perfis')
    .select('*')
    .eq('id', user.id)
    .single();

  if (error || !perfil || !['assessor', 'chefe_gabinete'].includes(perfil.cargo)) {
    await sb.auth.signOut();
    showGabAlert('Acesso restrito: esta conta não possui permissão de equipe do gabinete.');
    return;
  }

  equipePerfil = perfil;
  const cargoLabel = perfil.cargo === 'chefe_gabinete' ? 'Chefe de Gabinete' : 'Assessoria';
  document.getElementById('gab-user-info').textContent = `${perfil.nome_completo} • ${cargoLabel}`;

  const boxEquipe = document.getElementById('box-equipe');
  if (boxEquipe && perfil.cargo === 'chefe_gabinete') {
    boxEquipe.classList.remove('hidden');
    carregarEquipe();
  }

  authScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  carregarDadosGabinete();
}

document.getElementById('btn-gab-logout').addEventListener('click', async () => {
  await sb.auth.signOut();
  equipePerfil = null;
  appScreen.classList.add('hidden');
  authScreen.classList.remove('hidden');
});

// CARREGAR OCORRÊNCIAS + TODOS OS PERFIS DOS CIDADÃOS
async function carregarDadosGabinete() {
  const [resOc, resPerfis] = await Promise.all([
    sb.from('ocorrencias').select('*').order('created_at', { ascending: false }),
    sb.from('perfis').select('*')
  ]);

  if (!resPerfis.error && resPerfis.data) {
    perfisMap = {};
    resPerfis.data.forEach(p => { perfisMap[p.id] = p; });
  }

  if (!resOc.error && resOc.data) {
    ocorrencias = resOc.data;
    atualizarKPIs();
    renderizarGabinete();
  }
}

function atualizarKPIs() {
  document.getElementById('gkpi-total').textContent = ocorrencias.length;
  document.getElementById('gkpi-chefe').textContent =
    ocorrencias.filter(o => o.encaminhado_para === 'Chefe de Gabinete').length;
  document.getElementById('gkpi-assessoria').textContent =
    ocorrencias.filter(o => (o.encaminhado_para || 'Assessoria') === 'Assessoria').length;
  document.getElementById('gkpi-realizado').textContent =
    ocorrencias.filter(o => o.status === 'Realizado').length;
}

function renderizarGabinete() {
  const filaFiltro = document.getElementById('gfilter-fila').value;
  const statusFiltro = document.getElementById('gfilter-status').value;
  const bairroFiltro = document.getElementById('gfilter-bairro').value;
  const busca = document.getElementById('gfilter-busca').value.trim().toLowerCase();

  const filtradas = ocorrencias.filter(oc => {
    const filaAtual = oc.encaminhado_para || 'Assessoria';
    const perfil = perfisMap[oc.user_id];
    if (filaFiltro && filaAtual !== filaFiltro) return false;
    if (statusFiltro && oc.status !== statusFiltro) return false;
    if (bairroFiltro && oc.bairro !== bairroFiltro) return false;
    if (busca) {
      const textoBusca = `#${oc.id} ${oc.autor_nome} ${perfil?.whatsapp || ''} ${oc.endereco} ${oc.categoria}`.toLowerCase();
      if (!textoBusca.includes(busca)) return false;
    }
    return true;
  });

  const container = document.getElementById('gab-list');
  if (filtradas.length === 0) {
    container.innerHTML = '<p class="empty-msg">Nenhuma ocorrência encontrada com esses filtros.</p>';
    return;
  }

  container.innerHTML = filtradas.map(oc => {
    const perfil = perfisMap[oc.user_id];
    const dataFmt = new Date(oc.created_at).toLocaleDateString('pt-BR');
    const nascFmt = perfil?.data_nascimento
      ? new Date(perfil.data_nascimento + 'T00:00:00').toLocaleDateString('pt-BR')
      : 'N/D';
    const filaAtual = oc.encaminhado_para || 'Assessoria';
    const wppLimpo = (perfil?.whatsapp || '').replace(/\D/g, '');

    return `
      <article class="oc-card">
        <div class="oc-top">
          <span class="badge-cat">#${oc.id} • ${oc.categoria}</span>
          <span class="badge-status status-${oc.status}">${oc.status}</span>
        </div>

        <div style="font-size:12px; font-weight:700; color:${filaAtual === 'Chefe de Gabinete' ? '#1579e6' : '#0d3e7c'};">
          ${filaAtual === 'Chefe de Gabinete' ? 'Fila: Chefe de Gabinete' : 'Fila: Assessoria'} • ${oc.cobrancas} apoio(s)
        </div>

        <!-- DADOS COMPLETOS DO SOLICITANTE -->
        <div style="background:#eaf6ff; border:1px solid #b9deff; border-radius:4px; padding:10px; font-size:12px;">
          <strong>Solicitante:</strong> ${perfil?.nome_completo || oc.autor_nome}<br/>
          <strong>WhatsApp:</strong> ${perfil?.whatsapp || 'Não informado'}
          ${wppLimpo ? `<a href="https://wa.me/55${wppLimpo}" target="_blank" style="color:#1579e6; font-weight:700; margin-left:6px;">[Chamar]</a>` : ''}<br/>
          <strong>Reside em:</strong> ${perfil?.bairro || 'N/D'} • <strong>Nasc.:</strong> ${nascFmt}
        </div>

        ${oc.foto_base64 ? `<img src="${oc.foto_base64}" class="oc-img" alt="Foto da ocorrência" />` : ''}

        <div>
          <strong>${oc.bairro} - ${oc.endereco}</strong>
          <p style="margin-top:4px;">${oc.descricao}</p>
        </div>

        <div class="gabinete-note">
          <strong>Despacho Interno:</strong> ${oc.despacho_interno || 'Sem despacho registrado.'}<br/>
          <strong>Nota ao Público:</strong> ${oc.nota_gabinete}
        </div>

        <div class="oc-footer">
          <span class="oc-meta">Registrado em ${dataFmt}</span>
          <button type="button" class="btn-cobrar" onclick="abrirModalTramitar(${oc.id})">
            Tramitar / Encaminhar
          </button>
        </div>
      </article>
    `;
  }).join('');
}

// FILTROS EM TEMPO REAL
document.getElementById('gfilter-fila').addEventListener('change', renderizarGabinete);
document.getElementById('gfilter-status').addEventListener('change', renderizarGabinete);
document.getElementById('gfilter-bairro').addEventListener('change', renderizarGabinete);
document.getElementById('gfilter-busca').addEventListener('input', renderizarGabinete);

// MODAL DE TRAMITAÇÃO
const modalTramitar = document.getElementById('modal-tramitar');
document.getElementById('btn-close-tramitar').addEventListener('click', () => modalTramitar.classList.add('hidden'));

function atualizarPreviewPadrao() {
  if (!ocorrenciaSelecionada) return;
  const perfil = perfisMap[ocorrenciaSelecionada.user_id];
  const destino = document.getElementById('tr-destino').value;
  const despacho = document.getElementById('tr-despacho').value;
  document.getElementById('tr-texto-padrao').value =
    gerarFormatoPadrao(ocorrenciaSelecionada, perfil, apoiosSelecionados, destino, despacho);
}

document.getElementById('tr-destino').addEventListener('change', atualizarPreviewPadrao);
document.getElementById('tr-despacho').addEventListener('input', atualizarPreviewPadrao);

window.abrirModalTramitar = async function (id) {
  const oc = ocorrencias.find(item => item.id === id);
  if (!oc) return;
  ocorrenciaSelecionada = oc;
  apoiosSelecionados = [];
  const perfil = perfisMap[oc.user_id];

  const statusDrive = document.getElementById('tr-drive-status');
  if (statusDrive) {
    statusDrive.classList.add('hidden');
    statusDrive.innerHTML = '';
  }

  document.getElementById('modal-tramitar-titulo').textContent = `Tramitar Ocorrência #${oc.id}`;
  document.getElementById('modal-cidadao-box').innerHTML = `
    <strong>Cidadão:</strong> ${perfil?.nome_completo || oc.autor_nome} |
    <strong>WhatsApp:</strong> ${perfil?.whatsapp || 'N/D'} |
    <strong>Bairro:</strong> ${perfil?.bairro || 'N/D'}
  `;

  const filaAtual = oc.encaminhado_para || 'Assessoria';
  document.getElementById('tr-destino').value =
    filaAtual === 'Assessoria' ? 'Chefe de Gabinete' : 'Assessoria';
  document.getElementById('tr-status').value = oc.status;
  document.getElementById('tr-despacho').value = oc.despacho_interno || '';
  document.getElementById('tr-nota-publica').value = oc.nota_gabinete || '';
  document.getElementById('tr-texto-padrao').value = 'Carregando dados de todos os envolvidos...';

  modalTramitar.classList.remove('hidden');

  const { data: apoios } = await sb
    .from('ocorrencia_cobrancas')
    .select('user_id, created_at')
    .eq('ocorrencia_id', oc.id)
    .order('created_at', { ascending: true });

  const idsFaltantes = (apoios || [])
    .map(a => a.user_id)
    .filter(uid => uid && !perfisMap[uid]);

  if (idsFaltantes.length > 0) {
    const { data: novosPerfis } = await sb
      .from('perfis')
      .select('*')
      .in('id', idsFaltantes);

    (novosPerfis || []).forEach(p => { perfisMap[p.id] = p; });
  }

  if (!ocorrenciaSelecionada || ocorrenciaSelecionada.id !== oc.id) return;
  apoiosSelecionados = apoios || [];
  atualizarPreviewPadrao();
};

// COPIAR TEXTO PADRÃO
document.getElementById('btn-copiar-padrao').addEventListener('click', () => {
  const texto = document.getElementById('tr-texto-padrao').value;
  navigator.clipboard.writeText(texto);
  const btn = document.getElementById('btn-copiar-padrao');
  btn.textContent = '✓ Copiado!';
  setTimeout(() => { btn.textContent = '📋 Copiar Texto'; }, 2000);
});

// ENVIAR DIRETO NO WHATSAPP COM FORMATO PADRÃO
document.getElementById('btn-wpp-padrao').addEventListener('click', () => {
  const texto = encodeURIComponent(document.getElementById('tr-texto-padrao').value);
  window.open(`https://wa.me/?text=${texto}`, '_blank');
});

// GERAR PDFS NO DRIVE + INSERIR LINHA NA PLANILHA
const btnEnviarPlanilha = document.getElementById('btn-enviar-planilha');
if (btnEnviarPlanilha) {
  btnEnviarPlanilha.addEventListener('click', async () => {
    if (!ocorrenciaSelecionada) return;

    const oc = ocorrenciaSelecionada;
    const perfil = perfisMap[oc.user_id];
    const statusDrive = document.getElementById('tr-drive-status');

    const dt = new Date(oc.created_at);
    const dataRegFormatada = `${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR')}`;
    const nascFormatada = perfil?.data_nascimento
      ? new Date(perfil.data_nascimento + 'T00:00:00').toLocaleDateString('pt-BR')
      : '';

    const payload = {
      protocolo: oc.id,
      data_registro: dataRegFormatada,
      solicitante: perfil?.nome_completo || oc.autor_nome || '',
      whatsapp: perfil?.whatsapp || '',
      nascimento: nascFormatada,
      bairro_residencia: perfil?.bairro || '',
      bairro_ocorrencia: oc.bairro || '',
      categoria: oc.categoria || '',
      endereco: oc.endereco || '',
      descricao: oc.descricao || '',
      status: document.getElementById('tr-status').value,
      foto_base64: oc.foto_base64 || ''
    };

    btnEnviarPlanilha.disabled = true;
    btnEnviarPlanilha.textContent = 'Gerando PDFs...';
    statusDrive.classList.remove('hidden');
    statusDrive.innerHTML = 'Enviando dados e gerando PDFs no Google Drive...';

    try {
      const resp = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      const res = await resp.json();

      if (res.ok) {
        statusDrive.innerHTML = `
          <strong>✓ Registrado na Planilha e no Drive!</strong><br/>
          <a href="${res.urlIndicacao}" target="_blank" style="color:#1579e6; font-weight:700;">Abrir PDF da Indicação</a>
          ${res.urlFoto ? ` • <a href="${res.urlFoto}" target="_blank" style="color:#1579e6; font-weight:700;">Abrir PDF da Foto</a>` : ''}
        `;
      } else {
        statusDrive.innerHTML = `<strong>Erro no Apps Script:</strong> ${res.erro || 'Falha desconhecida.'}`;
      }
    } catch (err) {
      statusDrive.innerHTML = `<strong>Erro de conexão:</strong> ${err.message}`;
    } finally {
      btnEnviarPlanilha.disabled = false;
      btnEnviarPlanilha.textContent = '📄 Gerar PDFs + Planilha';
    }
  });
}

// SALVAR TRAMITAÇÃO NO SUPABASE
document.getElementById('form-tramitar').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!ocorrenciaSelecionada) return;

  const btn = document.getElementById('btn-salvar-tramitacao');
  btn.disabled = true;
  btn.textContent = 'Salvando...';

  const updates = {
    encaminhado_para: document.getElementById('tr-destino').value,
    status: document.getElementById('tr-status').value,
    despacho_interno: document.getElementById('tr-despacho').value.trim(),
    nota_gabinete: document.getElementById('tr-nota-publica').value.trim()
  };

  const { error } = await sb
    .from('ocorrencias')
    .update(updates)
    .eq('id', ocorrenciaSelecionada.id);

  if (error) {
    alert('Erro ao salvar tramitação: ' + error.message);
  } else {
    modalTramitar.classList.add('hidden');
    carregarDadosGabinete();
  }

  btn.disabled = false;
  btn.textContent = 'Salvar Tramitação';
});

// GESTÃO DA EQUIPE DO GABINETE
async function carregarEquipe() {
  const lista = document.getElementById('lista-equipe');
  if (!lista) return;

  const { data, error } = await sb.rpc('listar_equipe_gabinete');
  if (error || !data) return;

  lista.innerHTML = data.map(m => {
    const cargoLabel = m.cargo === 'chefe_gabinete' ? 'Chefe de Gabinete' : 'Assessor';
    const btnRemover = (m.cargo === 'assessor')
      ? ` <button type="button" onclick="removerMembroEquipe('${m.email}')" style="color:#0d3e7c; background:none; border:none; cursor:pointer; text-decoration:underline; font-size:12px;">Remover</button>`
      : '';
    return `<span style="display:inline-block; background:#eaf6ff; border:1px solid #b9deff; padding:4px 8px; border-radius:4px; margin:4px 6px 0 0;"><strong>${m.nome_completo}</strong> (${m.email}) - ${cargoLabel}${btnRemover}</span>`;
  }).join('');
}

window.removerMembroEquipe = async function (email) {
  if (!confirm(`Remover acesso de ${email} ao painel do gabinete?`)) return;
  const { error } = await sb.rpc('definir_cargo_por_email', { p_email: email, p_cargo: 'cidadao' });
  if (error) {
    alert(error.message);
    return;
  }
  carregarEquipe();
};

const formEquipe = document.getElementById('form-liberar-equipe');
if (formEquipe) {
  formEquipe.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('equipe-email');
    const btn = document.getElementById('btn-liberar-equipe');
    const email = input.value.trim();

    btn.disabled = true;
    btn.textContent = 'Liberando...';

    const { error } = await sb.rpc('definir_cargo_por_email', { p_email: email, p_cargo: 'assessor' });

    btn.disabled = false;
    btn.textContent = '+ Liberar Acesso';

    if (error) {
      alert(error.message);
      return;
    }

    input.value = '';
    alert('Acesso liberado! O botão Painel do Gabinete já aparece na conta desse integrante.');
    carregarEquipe();
  });
}

// VERIFICA SESSÃO ATIVA
sb.auth.getSession().then(({ data }) => {
  if (data.session) verificarEAbrirPainel(data.session.user);
});