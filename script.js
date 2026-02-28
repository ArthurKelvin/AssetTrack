let currentRole = null;
let allAssets = [];
let currentFilter = 'all';
let typeChartInstance = null;
let statusChartInstance = null;
console.log('script.js loaded');

// Test alert to verify JS is running
setTimeout(function(){
  console.log('Test: Can click Admin button to show login form');
}, 100);

// Simple toggle function for admin button
function toggleAdmin(){
  console.log('toggleAdmin() called');
  const sec = document.getElementById('admin');
  console.log('Admin element:', sec);
  if(sec){
    const isHidden = sec.style.display === 'none' || sec.style.display === '';
    if(isHidden){
      sec.style.display = 'block';
      console.log('Admin section displayed (display: block)');
    } else {
      sec.style.display = 'none';
      console.log('Admin section hidden (display: none)');
    }
    // Try to scroll it into view
    try {
      sec.scrollIntoView({behavior:'smooth'});
    } catch(e) {
      console.log('scrollIntoView not supported:', e);
    }
  } else {
    console.error('Admin section with id="admin" not found');
  }
}

// Wait for DOM to be ready
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', initializeApp);
} else {
  initializeApp();
}

function initializeApp(){
  console.log('DOM ready, initializing app');
  setupForms();
  initCharts();
  fetchAssets();
  fetchReport();
  checkSession();
}

function setupForms(){
  const contactForm = document.getElementById('contactForm');
  if(contactForm){
    contactForm.addEventListener('submit', function(e){
      e.preventDefault();
      const email = document.getElementById('email').value;
      alert('Thanks — we\'ll reach out to ' + (email || 'you') + '.');
      this.reset();
    });
  }
  
  document.getElementById('adminForm')?.addEventListener('submit', submitAdminAsset);
  document.getElementById('loginForm')?.addEventListener('submit', loginSubmit);
  document.getElementById('logoutBtn')?.addEventListener('click', logout);
  
  document.getElementById('userForm')?.addEventListener('submit', async function(e){
    e.preventDefault();
    const name = document.getElementById('u_name').value.trim();
    const pwd = document.getElementById('u_pass').value;
    const role = document.getElementById('u_role').value;
    if(!name || !pwd) return;
    try{
      const resp = await fetch('/api/users', {
        method:'POST',
        credentials:'same-origin',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({user:name,pass:pwd,role:role})
      });
      if(!resp.ok){
        const err = await resp.json().catch(()=>({error:'failed'}));
        throw new Error(err.error || 'failed');
      }
      this.reset();
      loadUsers();
      showMessage('User added','success');
    }catch(err){
      showMessage('Could not add user: ' + err.message,'error');
    }
  });
  
  console.log('Forms setup complete');
}

async function fetchAssets(){
  const container = document.getElementById('dashboardPreview');
  if(!container) return;
  container.innerHTML = 'Loading assets...';
  try{
    const resp = await fetch('/api/assets');
    if(!resp.ok) throw new Error('Network error');
    const data = await resp.json();
    if(!Array.isArray(data)){
      allAssets = [];
    } else {
      allAssets = data;
    }
    updateDashboard();
  }catch(err){
    container.innerHTML = '<div style="padding:2rem;text-align:center;color:#ef4444">Failed to load assets</div>';
    console.error(err);
  }
}

function updateDashboard(){
  // Update statistics
  const stats = {
    total: allAssets.length,
    active: allAssets.filter(a => a.status === 'active' || !a.status).length,
    maint: allAssets.filter(a => a.status === 'maintenance').length,
    retired: allAssets.filter(a => a.status === 'retired').length
  };
  
  document.getElementById('statTotal').textContent = stats.total;
  document.getElementById('statActive').textContent = stats.active;
  document.getElementById('statMaint').textContent = stats.maint;
  document.getElementById('statRetired').textContent = stats.retired;
  
  // Render filtered assets
  renderAssets();
  // also refresh report panel if needed
  if(window.reportData) renderReport();
}

function filterAssets(status){
  currentFilter = status;
  document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
  document.querySelector(`[data-filter="${status}"]`).classList.add('active');
  renderAssets();
}

function exportAssets(format){
  // Build query string based on current filter
  let query = `?format=${format}`;
  if(currentFilter !== 'all'){
    query += `&status=${currentFilter}`;
  }
  // Create a hidden link and trigger download
  const link = document.createElement('a');
  link.href = `/api/assets/export${query}`;
  link.download = true;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showMessage(`Exported as ${format.toUpperCase()}`, 'success');
}

function renderAssets(){
  const container = document.getElementById('dashboardPreview');
  
  let filtered = allAssets;
  if(currentFilter !== 'all'){
    filtered = allAssets.filter(a => {
      const status = a.status || 'active';
      return status === currentFilter;
    });
  }
  
  if(filtered.length === 0){
    container.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📭</div><p>No assets found</p></div>';
    return;
  }
  
  const cards = filtered.map(asset => {
    const status = asset.status || 'active';
    const statusColor = {
      'active': '#dcfce7',
      'maintenance': '#fef3c7',
      'retired': '#fee2e2'
    }[status] || '#dcfce7';
    
    const statusDot = {
      'active': '●',
      'maintenance': '⚙',
      'retired': '↳'
    }[status] || '●';
    
    return `
      <div class="asset-card">
        <div class="asset-card-header">
          <span class="asset-type-badge">${escapeHtml(asset.type || 'Unknown')}</span>
          <span class="asset-status ${status}" style="background:${statusColor}">
            <span class="asset-status-dot">${statusDot}</span>
            ${status}
          </span>
        </div>
        <div class="asset-card-body">
          <h3 class="asset-name">${escapeHtml(asset.name)}</h3>
          <div class="asset-detail">
            <span class="asset-detail-label">Serial</span>
            <span class="asset-detail-value">${escapeHtml(asset.serial || 'N/A')}</span>
          </div>
          <div class="asset-detail">
            <span class="asset-detail-label">Location</span>
            <span class="asset-detail-value">${escapeHtml(asset.location || 'N/A')}</span>
          </div>
          ${asset.created_at ? `<div class="asset-detail">
            <span class="asset-detail-label">Added</span>
            <span class="asset-detail-value">${new Date(asset.created_at).toLocaleDateString()}</span>
          </div>` : ''}
        </div>
      </div>
    `;
  }).join('');
  
  container.innerHTML = cards;
}

function escapeHtml(s){
  if(s==null) return '';
  return String(s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[c];
  });
}

// report fetching / rendering
let reportData = null;
async function fetchReport(){
  try{
    const resp = await fetch('/api/reports/summary');
    if(!resp.ok) throw new Error('network');
    reportData = await resp.json();
    renderReport();
  }catch(err){
    console.error('failed to load report', err);
  }
}

function renderReport(){
  if(!reportData) return;
  const container = document.getElementById('reportContainer');
  if(!container) return;
  // simple cards: number of distinct types, statuses, locations
  const types = Object.keys(reportData.by_type||{}).length;
  const statuses = Object.keys(reportData.by_status||{}).length;
  const locs = Object.keys(reportData.by_location||{}).length;
  container.innerHTML = `
    <div class="stat-card">
      <div class="stat-icon" style="background:#d1fae5">🔢</div>
      <div class="stat-content">
        <div class="stat-label">Types</div>
        <div class="stat-value">${types}</div>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon" style="background:#fde68a">⚙️</div>
      <div class="stat-content">
        <div class="stat-label">Statuses</div>
        <div class="stat-value">${statuses}</div>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-icon" style="background:#c7d2fe">📍</div>
      <div class="stat-content">
        <div class="stat-label">Locations</div>
        <div class="stat-value">${locs}</div>
      </div>
    </div>
  `;
  const recentEl = document.getElementById('recentList');
  if(recentEl){
    const rec = (reportData.recent || []).map(a => escapeHtml(a.name)).join(', ');
    recentEl.innerHTML = rec ? `<strong>Recent:</strong> ${rec}` : '';
  }
  // Update charts with latest data
  updateCharts();
}

// Chart.js chart management
function initCharts(){
  const typeCtx = document.getElementById('typeChart');
  const statusCtx = document.getElementById('statusChart');
  if(!typeCtx || !statusCtx) return;
  
  const colors = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899'];
  
  typeChartInstance = new Chart(typeCtx, {
    type: 'bar',
    data: { labels: [], datasets: [{ label: 'Count', data: [], backgroundColor: colors[0], borderColor: colors[0], borderWidth: 1 }] },
    options: { responsive: true, maintainAspectRatio: true, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true } } }
  });
  
  statusChartInstance = new Chart(statusCtx, {
    type: 'doughnut',
    data: { labels: [], datasets: [{ data: [], backgroundColor: colors }] },
    options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'bottom' } } }
  });
}

function updateCharts(){
  if(!reportData || !typeChartInstance || !statusChartInstance) return;
  
  const byType = reportData.by_type || {};
  const byStatus = reportData.by_status || {};
  
  // Update type chart
  const typeLabels = Object.keys(byType);
  const typeValues = Object.values(byType);
  typeChartInstance.data.labels = typeLabels;
  typeChartInstance.data.datasets[0].data = typeValues;
  typeChartInstance.update();
  
  // Update status chart
  const statusLabels = Object.keys(byStatus);
  const statusValues = Object.values(byStatus);
  statusChartInstance.data.labels = statusLabels;
  statusChartInstance.data.datasets[0].data = statusValues;
  statusChartInstance.update();
}

// notification animation helper
function showMessage(text, type='success'){
  const container = document.getElementById('notif');
  if(!container) return;
  const msg = document.createElement('div');
  msg.className = 'msg ' + type;
  msg.textContent = text;
  container.appendChild(msg);
  setTimeout(()=>{
    msg.style.animation = 'slideOut 0.4s forwards';
    msg.addEventListener('animationend',()=>msg.remove());
  },2000);
}

// initial load
fetchAssets();

// Admin UI: submit new asset and list/delete
async function submitAdminAsset(e){
  e.preventDefault();
  const name = document.getElementById('a_name').value.trim();
  const type = document.getElementById('a_type').value.trim();
  const serial = document.getElementById('a_serial').value.trim();
  const location = document.getElementById('a_location').value.trim();
  const status = document.getElementById('a_status').value;
  if(!name || !type) return alert('Name and type are required');
  try{
    const resp = await fetch('/api/assets', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({name,type,serial,location,status})
    });
    if(!resp.ok){
      const err = await resp.json().catch(()=>({error:'unknown'}));
      throw new Error(err.error || 'Failed to add asset');
    }
    document.getElementById('adminForm').reset();
    await loadAdminAssets();
    await fetchAssets();
    showMessage('Asset added','success');
  }catch(err){
    alert('Failed to add asset: ' + err.message);
  }
}

async function loadAdminAssets(){
  const container = document.getElementById('adminList');
  container.innerHTML = 'Loading…';
  try{
    const resp = await fetch('/api/assets', {credentials:'same-origin'});
    const data = await resp.json();
    if(!Array.isArray(data) || data.length===0){
      container.innerHTML = '<div class="muted">No assets found.</div>';
      return;
    }
    const rows = data.map(a => `
      <div class="admin-row" style="display:flex;justify-content:space-between;padding:.4rem .5rem;border:1px solid #eef2f7;border-radius:6px;margin-bottom:.4rem;align-items:center">
        <div style="flex:1">
          <strong>${escapeHtml(a.name)}</strong> <span style="color:#64748b">${escapeHtml(a.type)}</span>
          <div style="color:#94a3b8;font-size:.9rem">${escapeHtml(a.serial || '')} — ${escapeHtml(a.location || '')}</div>
        </div>
        <div style="margin-left:1rem">
          <button class="btn-outline" data-id="${a.id}" onclick="deleteAsset(this.dataset.id)">Delete</button>
        </div>
      </div>`).join('');
    container.innerHTML = rows;
    if(currentRole){ applyRole(currentRole); }
  }catch(err){
    container.innerHTML = '<div style="color:#ef4444">Failed to load assets</div>';
  }
}

async function deleteAsset(id){
  if(!confirm('Delete this asset?')) return;
  try{
    const resp = await fetch('/api/assets/' + encodeURIComponent(id), {method:'DELETE', credentials:'same-origin'});
    if(!resp.ok) throw new Error('delete failed');
    await loadAdminAssets();
    await fetchAssets();
    showMessage('Asset deleted','success');
  }catch(err){
    alert('Failed to delete asset');
  }
}

// user management
async function loadUsers(){
  const container = document.getElementById('userList');
  container.innerHTML = 'Loading…';
  try{
    const resp = await fetch('/api/users', {credentials:'same-origin'});
    if(!resp.ok) throw new Error('failed');
    const users = await resp.json();
    if(!Array.isArray(users) || users.length===0){
      container.innerHTML = '<div class="muted">No users.</div>';
      return;
    }
    const rows = users.map(u=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:.3rem .4rem;border:1px solid #eef2f7;border-radius:6px;margin-bottom:.3rem">
        <span>${escapeHtml(u.user)} <small style=\"color:#64748b\">(${escapeHtml(u.role)})</small></span>
        <span>
          <button class="btn-outline btn-sm" data-user="${u.user}" onclick="promptChange('${u.user}')">Change pwd/role</button>
          <button class="btn-outline btn-sm" data-user="${u.user}" onclick="deleteUser('${u.user}')">Delete</button>
        </span>
      </div>`).join('');
    container.innerHTML = rows;
  }catch(err){
    container.innerHTML = '<div class="muted">Failed to load users.</div>';
  }
}

async function promptChange(u){
  const pwd = prompt('New password for ' + u + ' (leave blank to keep)');
  let role = prompt('New role for ' + u + ' (admin/readonly, leave blank to keep)');
  if(!pwd && !role) return;
  const body = {};
  if(pwd) body.pass = pwd;
  if(role) body.role = role;
  try{
    const resp = await fetch('/api/users/' + encodeURIComponent(u), {
      method:'PUT',
      credentials:'same-origin',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify(body)
    });
    if(!resp.ok){
      const err = await resp.json().catch(()=>({error:'failed'}));
      throw new Error(err.error || 'failed');
    }
    showMessage('User updated','success');
    loadUsers();
  }catch(err){
    showMessage('Could not update user: ' + err.message,'error');
  }
}

async function deleteUser(u){
  if(!confirm('Delete user ' + u + '?')) return;
  try{
    const resp = await fetch('/api/users/' + encodeURIComponent(u), {method:'DELETE',credentials:'same-origin'});
    if(!resp.ok) throw new Error('failed');
    loadUsers();
    showMessage('User deleted','success');
  }catch(err){
    showMessage('Could not delete user','error');
  }
}


// login handling
async function loginSubmit(e){
  e.preventDefault();
  const user = document.getElementById('login_user').value.trim();
  const pass = document.getElementById('login_pass').value;
  try{
    const resp = await fetch('/api/login', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:JSON.stringify({user,pass})});
    if(!resp.ok) throw new Error('invalid');
    const info = await resp.json();
    document.getElementById('loginForm').style.display = 'none';
    document.getElementById('adminArea').style.display = 'block';
    await loadAdminAssets();
    await loadUsers();
    applyRole(info.role);
    showMessage('Login successful','success');
  }catch(err){
    showMessage('Login failed','error');
  }
}

function logout(){
  fetch('/api/logout', {method:'POST', credentials:'same-origin'}).finally(()=>{
    document.getElementById('loginForm').style.display = 'flex';
    document.getElementById('adminArea').style.display = 'none';
    showMessage('Logged out','success');
  });
}

// apply role restrictions to UI
function applyRole(role){
  if(role !== 'admin'){
    // disable add asset form
    document.getElementById('adminForm')?.querySelector('button')?.setAttribute('disabled','');
    // disable user form
    document.getElementById('userForm')?.querySelector('button')?.setAttribute('disabled','');
    // hide delete buttons for assets & users
    document.querySelectorAll('.admin-row button, #userList button').forEach(b=>b.style.display='none');
  }
}

// check session on load
async function checkSession(){
  try{
    const resp = await fetch('/api/whoami', {credentials:'same-origin'});
    if(resp.ok){
      const info = await resp.json();
      currentRole = info.role;
      document.getElementById('loginForm').style.display = 'none';
      document.getElementById('adminArea').style.display = 'block';
      await loadAdminAssets();
      await loadUsers();
      applyRole(currentRole);
    }
  }catch(e){ /* not logged in */ }
}

