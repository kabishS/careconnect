const { supabaseAuth, supabaseAdmin } = require('../config/supabase');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or malformed Authorization header' });
    }
    const token = authHeader.slice(7).trim();
    const { data, error } = await supabaseAuth.auth.getUser(token);

    if (error || !data?.user) {
      return res.status(401).json({ error: 'Invalid or expired session token' });
    }
    req.user = data.user;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireWorkspace(req, res, next) {
  try {
    const workspaceId = req.headers['x-workspace-id'] || req.query.workspace_id || req.body?.workspace_id;
    if (!workspaceId) {
      return res.status(400).json({ error: 'Workspace ID is required (x-workspace-id)' });
    }

    const { data: member, error } = await supabaseAdmin
      .from('workspace_members')
      .select('id, role, workspace_id')
      .eq('workspace_id', workspaceId)
      .eq('user_id', req.user.id)
      .single();

    if (error || !member) {
      return res.status(403).json({ error: 'Access denied to this workspace' });
    }

    req.workspaceId = workspaceId;
    req.memberRole = member.role;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdminRole(req, res, next) {
  if (!['owner', 'admin'].includes(req.memberRole)) {
    return res.status(403).json({ error: 'Admin or Owner privileges required for this action' });
  }
  next();
}

module.exports = { requireAuth, requireWorkspace, requireAdminRole };
