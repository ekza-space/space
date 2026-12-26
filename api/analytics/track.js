// Older builds may still send page views. Never store or relay their visitor IDs.
module.exports = function retired(_request, response) {
  response.status(204).end();
};
