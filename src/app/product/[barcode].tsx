import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { OffProduct } from '@/domain/off-product';
import { ProductScreen } from '@/screens/product';
import { useBarcodeLookup } from '@/services/use-barcode-lookup';
import { useRepositories } from '@/storage/repositories';

type Loaded = { userName: string | null; product: OffProduct | null };

/** Product sheet of a code (spec 2, FR-027 to FR-029). */
export default function ProductRoute() {
  const { barcode } = useLocalSearchParams<{ barcode: string }>();
  const { offProducts, barcodeNames } = useRepositories();
  const { refreshProduct } = useBarcodeLookup();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let current = true;
    Promise.all([barcodeNames.get(barcode), offProducts.get(barcode)]).then(
      ([userName, product]) => current && setLoaded({ userName, product }),
      () => current && router.back(),
    );
    return () => {
      current = false;
    };
  }, [barcode, barcodeNames, offProducts]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {loaded ? (
        <ProductScreen
          barcode={barcode}
          userName={loaded.userName}
          product={loaded.product}
          onRefresh={() => refreshProduct(barcode)}
          onBack={() => router.back()}
        />
      ) : (
        <ActivityIndicator style={{ flex: 1 }} />
      )}
    </SafeAreaView>
  );
}
