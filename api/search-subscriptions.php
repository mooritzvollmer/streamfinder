<?php
declare(strict_types=1);

// Keep the subscription-only response for clients running an earlier build.
function search_subscriptions(array $titles): array {
    return array_keys(array_filter(search_offer_kinds($titles), static function ($kinds) {
        return array_intersect(['FLATRATE','SUBSCRIPTION'], $kinds) !== [];
    }));
}

function search_offer_kinds(array $titles): array {
    $result = [];
    $pending = [];
    foreach ($titles as $item) {
        $key = $item['type'].'-'.$item['id'];
        $cached = cache_read('sf_offer_kinds_de_v1_'.$key);
        if ($cached === null) {
            $pending[$key] = $item;
        } else {
            $result[$key] = $cached;
        }
    }

    foreach (array_chunk($pending, 6, true) as $batch) {
        $fields = []; $variables = []; $definitions = [];
        foreach (array_values($batch) as $i => $item) {
            $var = 'title'.$i;
            $definitions[] = '$'.$var.':String!';
            $variables[$var] = $item['title'];
            $type = $item['type'] === 'tv' ? 'SHOW' : 'MOVIE';
            $fields[] = 't'.$i.':popularTitles(country:DE,first:10,filter:{searchQuery:$'.$var.',objectTypes:['.$type.']}) {
                edges { node { ... on MovieOrShow {
                    content(country:DE,language:de) { externalIds { imdbId } }
                    offers(country:DE,platform:WEB) { monetizationType presentationType standardWebURL package { clearName } }
                } } }
            }';
        }
        $json = fetch_json('https://apis.justwatch.com/graphql', [
            'query'=>'query('.implode(',', $definitions).'){'.implode(' ', $fields).'}',
            'variables'=>$variables,
        ], ['Content-Type: application/json']);
        foreach (array_values($batch) as $i => $item) {
            foreach ($json['data']['t'.$i]['edges'] ?? [] as $edge) {
                $node = $edge['node'] ?? [];
                if (($node['content']['externalIds']['imdbId'] ?? null) !== $item['id'] || !is_array($node['offers'] ?? null)) continue;
                $kinds = [];
                foreach ($node['offers'] as $offer) {
                    $kind = $offer['monetizationType'] ?? null;
                    if (!$kind || !is_array($offer) || !usable_german_offer($offer)) {
                        $kinds[] = 'UNKNOWN';
                    } else {
                        $kinds[] = $kind;
                    }
                }
                // Partial data can confirm a stream, but never a purchase-only result.
                if (!empty($json['errors'])) $kinds[] = 'UNKNOWN';
                $key = $item['type'].'-'.$item['id'];
                $result[$key] = array_values(array_unique($kinds));
                if (empty($json['errors'])) cache_write('sf_offer_kinds_de_v1_'.$key, $result[$key], 900);
                break;
            }
        }
    }
    return $result;
}
