# API Express avec Cache Redis & MongoDB

API REST construite avec Express, MongoDB et Redis permettant d'importer des produits depuis DummyJSON et de les paginer avec mise en cache par URL.

## Prérequis
- Node.js (v18+)
- MongoDB en cours d'exécution sur `127.0.0.1:27017`
- Redis en cours d'exécution sur `127.0.0.1:6379`

## Installation
```bash
npm install
node app.js
```

## Endpoints
- `GET /seed/products` : Importe les produits de DummyJSON dans MongoDB uniquement si la collection est vide.
- `GET /products?limit=10&skip=0` : Récupère les produits paginés depuis MongoDB ou Redis. Retourne `cache` (`HIT` ou `MISS`) et `duration`.
# learn_redis
