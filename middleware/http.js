function requestLogger(req, res, next) {
  const startedAt = Date.now();
  const path = req.path;

  res.once('finish', () => {
    const durationMs = Date.now() - startedAt;
    console.log(`${req.method} ${path} ${res.statusCode} ${durationMs} ms`);
  });

  next();
}

function notFound(req, res) {
  res.status(404).json({ message: 'Rutten finns inte' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const errorStatus = error.status ?? error.statusCode;
  const status =
    Number.isInteger(errorStatus) && errorStatus >= 400 && errorStatus <= 599
      ? errorStatus
      : 500;

  if (status >= 500) {
    console.error(`${req.method} ${req.path}`, error);
    return res.status(status).json({ message: 'Ett serverfel uppstod' });
  }

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Ogiltig JSON i anrop' });
  }

  return res.status(status).json({ message: 'Anropet kunde inte behandlas' });
}

module.exports = { requestLogger, notFound, errorHandler };
