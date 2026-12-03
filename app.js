const SUPABASE_URL = 'https://twusocutiijgmispynhu.supabase.co/rest/v1/';
const SUPABASE_ANON_KEY = 'sb_publishable_ENbKD5eFymyr_xc9Enuq1A_H8cOMJ5B';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let currentPerfil = null;
let todasOcorrencias = [];
let fotoBase64Atual = null;

const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const authAlert = document.getElementById('auth-alert');
const formLogin = document.getElementById('form-login');
const formRegister = document.getElementById('form-register');

function showAlert(msg, isSuccess = false) {
  authAlert.textContent = msg;
  authAlert.className = isSuccess ? 'alert success' : 'alert';
  authAlert.classList.remove('hidden');
}

document.getElementById('tab-login').addEventListener('click', () => {
  document.getElementById('tab-login').classList.add('active');
  document.getElementById('tab-register').classList.remove('active');
  formLogin.classList.remove('hidden');
  formRegister.classList.add('hidden');
  authAlert.classList.add('hidden');
});

document.getElementById('tab-register').addEventListener('click', () => {
  document.getElementById('tab-register').classList.add('active');
  document.getElementById('tab-login').classList.remove('active');
  formRegister.classList.remove('hidden');
  formLogin.classList.add('hidden');
  authAlert.classList.add('hidden');
});

document.getElementById('reg-whatsapp').addEventListener('input', (e) => {
  let v = e.target.value.replace(/\D/g, '').slice(0, 11);
  if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
  else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
  else if (v.length > 0) v = `(${v}`;
  e.target.value = v;
});

formRegister.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.getElementById('reg-nome').value.trim().replace(/\s+/g, ' ');
  if (nome.split(' ').filter(Boolean).length < 2) {
    showAlert('Por favor, informe seu nome e sobrenome completos.');
    return;
  }
  const whatsapp = document.getElementById('reg-whatsapp').value.trim();
  const bairro = document.getElementById('reg-bairro').value;
  const dataNascimento = document.getElementById('reg-nascimento').value;
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;

  const btn = document.getElementById('btn-register');
  btn.disabled = true;
  btn.textContent = 'Cadastrando...';

  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) {
    showAlert('Erro ao cadastrar: ' + error.message);
    btn.disabled = false;
    btn.textContent = 'Concluir Cadastro';
    return;
  }
  if (data.user) {
    const { error: perfilError } = await sb.from('perfis').insert({
      id: data.user.id, nome_completo: nome, whatsapp, bairro, data_nascimento: dataNascimento
    });
    if (perfilError) {
      showAlert('Conta criada, mas houve erro ao salvar perfil: ' + perfilError.message);
      btn.disabled = false;
      btn.textContent = 'Concluir Cadastro';
      return;
    }
    iniciarSessao(data.user);
  }
  btn.disabled = false;
  btn.textContent = 'Concluir Cadastro';
});

formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('btn-login');
  btn.disabled = true;
  btn.textContent = 'Entrando...';

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    showAlert('E-mail ou senha inválidos.');
    btn.disabled = false;
    btn.textContent = 'Entrar no Portal';
    return;
  }
  iniciarSessao(data.user);
  btn.disabled = false;
  btn.textContent = 'Entrar no Portal';
});

async function iniciarSessao(user) {
  currentUser = user;
  const { data: perfil } = await sb.from('perfis').select('*').eq('id', user.id).single();
  currentPerfil = perfil || { nome_completo: user.email, bairro: 'Icaraí' };
  document.getElementById('user-greeting').textContent =
    `Olá, ${currentPerfil.nome_completo.split(' ')[0]} • ${currentPerfil.bairro}`;
  document.getElementById('oc-bairro').value = currentPerfil.bairro;
  authScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  carregarOcorrencias();
}

document.getElementById('btn-logout').addEventListener('click', async () => {
  await sb.auth.signOut();
  currentUser = null;
  appScreen.classList.add('hidden');
  authScreen.classList.remove('hidden');
});

async function carregarOcorrencias() {
  const { data, error } = await sb.from('ocorrencias').select('*').order('created_at', { ascending: false });
  if (!error && data) {
    todasOcorrencias = data;
    atualizarKPIs();
    renderizarLista();
  }
}

function atualizarKPIs() {
  document.getElementById('kpi-total').textContent = todasOcorrencias.length;
  document.getElementById('kpi-analisado').textContent = todasOcorrencias.filter(o => o.status === 'Analisado').length;
  document.getElementById('kpi-protocolado').textContent = todasOcorrencias.filter(o => o.status === 'Protocolado').length;
  document.getElementById('kpi-realizado').textContent = todasOcorrencias.filter(o => o.status === 'Realizado').length;
}

function renderizarLista() {
  const bairroFiltro = document.getElementById('filter-bairro').value;
  const statusFiltro = document.getElementById('filter-status').value;
  const apenasMinhas = document.getElementById('filter-minhas').checked;

  const filtradas = todasOcorrencias.filter(oc => {
    if (bairroFiltro && oc.bairro !== bairroFiltro) return false;
    if (statusFiltro && oc.status !== statusFiltro) return false;
    if (apenasMinhas && oc.user_id !== currentUser.id) return false;
    return true;
  });

  const container = document.getElementById('ocorrencias-list');
  if (filtradas.length === 0) {
    container.innerHTML = '<p class="empty-msg">Nenhuma ocorrência encontrada com esses filtros.</p>';
    return;
  }

  container.innerHTML = filtradas.map(oc => {
    const dataFmt = new Date(oc.created_at).toLocaleDateString('pt-BR');
    const step1 = 'done';
    const step2 = ['Protocolado', 'Realizado', 'Vetado'].includes(oc.status) ? 'done' : '';
    const step3Class = oc.status === 'Realizado' ? 'final-ok' : (oc.status === 'Vetado' ? 'final-veto' : '');
    const step3Texto = oc.status === 'Vetado' ? 'Vetado' : 'Realizado';

    return `
      <article class="oc-card">
        <div class="oc-top">
          <span class="badge-cat">${oc.categoria}</span>
          <span class="badge-status status-${oc.status}">${oc.status}</span>
        </div>
        ${oc.foto_base64 ? `<img src="${oc.foto_base64}" class="oc-img" alt="Foto da ocorrência" />` : ''}
        <div>
          <strong>${oc.bairro} — ${oc.endereco}</strong>
          <p style="margin-top:4px;">${oc.descricao}</p>
        </div>
        <div class="stepper">
          <div class="step ${step1}">1. Analisado</div>
          <div class="step ${step2}">2. Protocolado</div>
          <div class="step ${step3Class}">3. ${step3Texto}</div>
        </div>
        <div class="gabinete-note"><strong>Andamento do Mandato:</strong> ${oc.nota_gabinete}</div>
        <div class="oc-footer">
          <span class="oc-meta">Por ${oc.autor_nome} • ${dataFmt}</span>
          <button type="button" class="btn-cobrar" onclick="reforcarCobranca(${oc.id}, ${oc.cobrancas})">
            Cobrar também (${oc.cobrancas})
          </button>
        </div>
      </article>
    `;
  }).join('');
}

window.reforcarCobranca = async function (id, atual) {
  const { error } = await sb.from('ocorrencias').update({ cobrancas: atual + 1 }).eq('id', id);
  if (!error) carregarOcorrencias();
};

document.getElementById('filter-bairro').addEventListener('change', renderizarLista);
document.getElementById('filter-status').addEventListener('change', renderizarLista);
document.getElementById('filter-minhas').addEventListener('change', renderizarLista);

document.getElementById('mob-todas').addEventListener('click', () => {
  document.getElementById('filter-minhas').checked = false;
  document.getElementById('mob-todas').classList.add('active');
  document.getElementById('mob-minhas').classList.remove('active');
  renderizarLista();
});

document.getElementById('mob-minhas').addEventListener('click', () => {
  document.getElementById('filter-minhas').checked = true;
  document.getElementById('mob-minhas').classList.add('active');
  document.getElementById('mob-todas').classList.remove('active');
  renderizarLista();
});

const modalNova = document.getElementById('modal-nova');
document.getElementById('btn-open-modal').addEventListener('click', () => modalNova.classList.remove('hidden'));
document.getElementById('mob-nova').addEventListener('click', () => modalNova.classList.remove('hidden'));
document.getElementById('btn-close-modal').addEventListener('click', () => modalNova.classList.add('hidden'));

function processarImagem(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      fotoBase64Atual = canvas.toDataURL('image/jpeg', 0.72);
      document.getElementById('photo-preview-img').src = fotoBase64Atual;
      document.getElementById('photo-preview-area').classList.remove('hidden');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

document.getElementById('input-camera').addEventListener('change', (e) => processarImagem(e.target.files[0]));
document.getElementById('input-galeria').addEventListener('change', (e) => processarImagem(e.target.files[0]));
document.getElementById('btn-remove-photo').addEventListener('click', () => {
  fotoBase64Atual = null;
  document.getElementById('photo-preview-area').classList.add('hidden');
});

document.getElementById('form-ocorrencia').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-submit-oc');
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  const nova = {
    user_id: currentUser.id,
    autor_nome: currentPerfil.nome_completo,
    categoria: document.getElementById('oc-categoria').value,
    bairro: document.getElementById('oc-bairro').value,
    endereco: document.getElementById('oc-endereco').value.trim(),
    descricao: document.getElementById('oc-descricao').value.trim(),
    foto_base64: fotoBase64Atual,
    acompanhar_mandato: document.getElementById('oc-cobrar').checked,
    status: 'Analisado',
    nota_gabinete: document.getElementById('oc-cobrar').checked
      ? 'Cobrança recebida pelo mandato e encaminhada para análise técnica.'
      : 'Registro público recebido no painel.'
  };

  const { error } = await sb.from('ocorrencias').insert(nova);
  if (error) {
    alert('Erro ao salvar ocorrência: ' + error.message);
  } else {
    document.getElementById('form-ocorrencia').reset();
    fotoBase64Atual = null;
    document.getElementById('photo-preview-area').classList.add('hidden');
    modalNova.classList.add('hidden');
    carregarOcorrencias();
  }
  btn.disabled = false;
  btn.textContent = 'Enviar Ocorrência';
});

sb.auth.getSession().then(({ data }) => {
  if (data.session) iniciarSessao(data.session.user);
});
