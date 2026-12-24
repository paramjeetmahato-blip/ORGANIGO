
"use strict";

// V146_CATALOG_CACHE_REGISTRY

const {createCache}=require("./ttlCache");

// V146Q_CACHE_METRICS

const monitoredCaches = new Map();

function registerCache(name,cache) {
  monitoredCaches.set(name,cache);
}


const masterCatalogCache=createCache({
  ttlMs:15000,
  maxEntries:1,
  maxPending:4,
  maxBytes:8*1024*1024
});

const categoryMetadataCache=createCache({
  ttlMs:30000,
  maxEntries:1,
  maxPending:4,
  maxBytes:1024*1024
});

// V146_PARTNER_DIRECTORY_CACHE

const partnerDirectoryCache=createCache({
  ttlMs:10000,
  maxEntries:1,
  maxPending:4,
  maxBytes:2*1024*1024
});

function invalidatePartnerDirectory(){
  partnerDirectoryCache.invalidate();
}

function invalidateMasterCatalog(){
  masterCatalogCache.invalidate();
}

function invalidateCategoryMetadata(){
  categoryMetadataCache.invalidate();
  masterCatalogCache.invalidate();
}

function invalidateCatalog(){
  masterCatalogCache.invalidate();
  categoryMetadataCache.invalidate();
}

function getCatalogCacheStatus(){
  return {
    master:masterCatalogCache.status(),
    categories:categoryMetadataCache.status(),
    partners:partnerDirectoryCache.status(),

    ...Object.fromEntries(
      [...monitoredCaches].map(
        ([name,cache])=>[name,cache.status()]
      )
    )
  };
}

module.exports={
  registerCache,
  partnerDirectoryCache,
  invalidatePartnerDirectory,
  masterCatalogCache,
  categoryMetadataCache,
  invalidateMasterCatalog,
  invalidateCategoryMetadata,
  invalidateCatalog,
  getCatalogCacheStatus
};
