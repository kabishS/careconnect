(function () {
  let mode = 'login';
  const form = document.getElementById('authForm');
  const alertBox = document.getElementById('authAlert');
  const regFields = document.getElementById('registerFields');
  const submitBtn = document.getElementById('authSubmitBtn');

  window.supabaseClient.auth.getSession().then(({ data }) => {
    if (data?.session) window.location.href = '/app.html';
  });

  document.querySelectorAll('#authTabs .nav-link').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#authTabs .nav-link').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      mode = btn.dataset.mode;
      regFields.classList.toggle('d-none', mode === 'login');
      submitBtn.textContent = mode === 'login' ? 'Sign In to Panel' : 'Create Account & Workspace';
      alertBox.classList.add('d-none');
    });
  });

  function showAlert(msg, type = 'danger') {
    alertBox.className = `alert alert-${type} small`;
    alertBox.textContent = msg;
    alertBox.classList.remove('d-none');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;
    alertBox.classList.add('d-none');

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const fullName = document.getElementById('fullName').value.trim();
    const workspaceName = document.getElementById('workspaceName').value.trim();

    try {
      let session = null;
      if (mode === 'register') {
        const { data, error } = await window.supabaseClient.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } }
        });
        if (error) throw error;
        session = data.session;
        if (!session) {
          showAlert('Check your email inbox to confirm your account, then sign in.', 'success');
          submitBtn.disabled = false;
          return;
        }
      } else {
        const { data, error } = await window.supabaseClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        session = data.session;
      }

      const bootRes = await fetch(`${window.PULSEDESK_CONFIG.API_BASE}/auth/bootstrap`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ full_name: fullName, workspace_name: workspaceName })
      });

      const rawText = await bootRes.text();
      let bootData = {};
      try {
        bootData = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(`Server error (${bootRes.status}): ${rawText.slice(0, 160)}`);
      }
      if (!bootRes.ok) throw new Error(bootData.error || 'Failed to bootstrap workspace');

      if (bootData.workspaces?.[0]?.id) {
        localStorage.setItem('pd_workspace_id', bootData.workspaces[0].id);
      }
      window.location.href = '/app.html';
    } catch (err) {
      showAlert(err.message);
      submitBtn.disabled = false;
    }
  });
})();
