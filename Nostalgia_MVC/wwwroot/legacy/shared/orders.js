(function(){
  window.NostalgiaOrders={load:async function(){return await window.NostalgiaApi.get('/api/orders');}};
})();
