import { Button } from 'panelui-native/components/button';
import { SearchBar } from 'panelui-native/components/search-bar';
import { useState } from 'react';
import { View } from 'react-native';
import { Answer, Nothing, Page, Section } from '@/components/page.tsx';
import { PersonRow } from '@/components/people.tsx';
import type { Page as Answers, Person } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { pretty } from '@/lib/format.ts';

const STEP = 50;

export default function People() {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(STEP);
  const people = useAsk(['people', search, limit], (api, signal) => api.get<Answers<Person>>('persons/', { search, limit }, signal));
  return (
    <Page title="People" about="Everybody who visited, the latest first">
      <SearchBar
        value={text} onChangeText={setText} debounce={250} onDebouncedChange={(t) => { setSearch(t.trim()); setLimit(STEP); }}
        placeholder="Name, email or ID" className="w-full max-w-[420px]"
      />
      <Section title={people.data?.count === undefined ? 'People' : `${pretty(people.data.count)} ${people.data.count === 1 ? 'person' : 'people'}`}>
        <Answer of={people} height={600} isEmpty={(p) => p.results.length === 0} empty={<Nothing title={search ? 'Nobody by that name' : 'Nobody yet'} />}>
          {(p) => (
            <View>
              {p.results.map((x, i) => <PersonRow key={x.id} person={x} last={i === p.results.length - 1} />)}
              {p.next && limit < 1000 ? <Button variant="outline" size="sm" className="mt-4 self-center" loading={people.isFetching} onPress={() => setLimit((n) => n + STEP)}>Show more</Button> : null}
            </View>
          )}
        </Answer>
      </Section>
    </Page>
  );
}
