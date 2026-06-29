function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.redirect('/login');
    }
    next();
}

function requireRole() {
    const roles = Array.from(arguments);
    return function(req, res, next) {
        if (!req.session.user) return res.redirect('/login');
        if (!roles.includes(req.session.user.perfil)) {
            return res.status(403).render('errors/403');
        }
        next();
    };
}

function requireAdmin(req, res, next) {
    return requireRole('admin', 'gerente')(req, res, next);
}

module.exports = { requireAuth, requireRole, requireAdmin };
